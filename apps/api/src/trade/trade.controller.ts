import { BadRequestException, Body, Controller, Get, Post, Put, Param, ParseUUIDPipe, UseGuards, ConflictException, NotFoundException } from '@nestjs/common';
import { ApiTags, ApiBearerAuth } from '@nestjs/swagger';
import { Prisma } from '@ai-mall/database';
import { DatabaseService } from '../database.service';
import { AuthGuard, CurrentUser } from '../auth/auth.guard';
import { Identity } from '../auth/auth.service';
import { CartDto, CheckoutDto } from './trade.dto';
import { conflict, isWriteConflict } from '../common/prisma-error';
import { PermissionsService } from '../merchants/permissions.service';
import { shippingAddressFields } from './shipping-address.controller';
const orderInclude={orders:{include:{items:true}}} satisfies Prisma.CheckoutInclude;
@ApiTags('trade') @ApiBearerAuth() @UseGuards(AuthGuard) @Controller('trade')
export class TradeController {
 constructor(private readonly db:DatabaseService,private readonly permissions:PermissionsService){}
 @Get('cart') async cart(@CurrentUser() user:Identity){
  const rows=await this.db.cartItem.findMany({where:{userId:user.userId},include:{sku:{include:{product:{include:{merchant:true}},inventory:true}}},take:50});
  return rows.map(({merchantId,skuId,quantity,sku})=>{
   const {product,inventory}=sku;
   const published=product.status==='PUBLISHED'&&product.merchant.status==='ACTIVE';
   return {merchantId,skuId,quantity,name:sku.name,title:product.title,merchant:product.merchant.name,priceFen:sku.priceFen,
    productId:published?product.id:null,shopSlug:published?product.merchant.slug:null,
    available:sku.active&&published&&(inventory?.onHand??0)-(inventory?.reserved??0)>=quantity};
  });
 }
 @Put('cart') async put(@CurrentUser() user:Identity,@Body() dto:CartDto){
  const key={userId:user.userId,merchantId:dto.merchantId,skuId:dto.skuId};
  if(dto.quantity===0){await this.db.cartItem.deleteMany({where:key});return {ok:true};}
  try{return await this.db.$transaction(async tx=>{
   const sku=await tx.sku.findFirst({where:{id:dto.skuId,merchantId:dto.merchantId,active:true,product:{status:'PUBLISHED',merchant:{status:'ACTIVE'}}},include:{inventory:true}});
   if(!sku)throw new NotFoundException('商品已下架');
   if((sku.inventory?.onHand??0)-(sku.inventory?.reserved??0)<dto.quantity)throw new ConflictException('库存不足');
   const existing=await tx.cartItem.findUnique({where:{userId_merchantId_skuId:key}});
   if(!existing&&await tx.cartItem.count({where:{userId:user.userId}})>=50)throw new ConflictException('购物车最多 50 项');
   return tx.cartItem.upsert({where:{userId_merchantId_skuId:key},create:{...key,quantity:dto.quantity},update:{quantity:dto.quantity}});
  },{isolationLevel:Prisma.TransactionIsolationLevel.Serializable});}catch(e){conflict(e);}
 }
 @Post('checkout') async checkout(@CurrentUser() user:Identity,@Body() dto:CheckoutDto){
  const key={userId:user.userId,requestKey:dto.requestKey};
  try{return await this.db.$transaction(async tx=>{
   const previous=await tx.checkout.findUnique({where:{userId_requestKey:key},include:orderInclude});if(previous)return previous;
   if(!dto.addressId)throw new BadRequestException('请选择收货地址');
   const address=await tx.shippingAddress.findFirst({where:{id:dto.addressId,userId:user.userId},select:shippingAddressFields});
   if(!address)throw new NotFoundException('收货地址不存在');
   // 将地址和高德坐标复制到订单，保留下单时的收货点。
   const {longitude,latitude,...addressDetails}=address;
   const shippingAddress=longitude!==null&&latitude!==null?{...addressDetails,longitude,latitude}:addressDetails;
   const selection=dto.items;
   if(selection&&new Set(selection.map(i=>i.merchantId+':'+i.skuId)).size!==selection.length)throw new ConflictException('重复选择商品');
   const cart=await tx.cartItem.findMany({where:{userId:user.userId,...(selection?{OR:selection.map(i=>({merchantId:i.merchantId,skuId:i.skuId}))}:{})},include:{sku:{include:{product:{include:{merchant:true}}}}},orderBy:[{merchantId:'asc'},{skuId:'asc'}],take:51});
   if(!cart.length||cart.length>50||(selection&&cart.length!==selection.length))throw new ConflictException('购物车为空或超过限制');
   const checkout=await tx.checkout.create({data:key});
   const groups=new Map<string,typeof cart>();
   for(const item of cart){
    const product=item.sku.product;
    const expected=selection?.find(i=>i.merchantId===item.merchantId&&i.skuId===item.skuId);
    if(expected&&(expected.quantity!==item.quantity||expected.priceFen!==item.sku.priceFen))throw new ConflictException('价格或数量已变化，请刷新购物车后确认');
    if(!item.sku.active||product.status!=='PUBLISHED'||product.merchant.status!=='ACTIVE')throw new ConflictException('购物车包含不可售商品');
    const reserved=await tx.$executeRaw`UPDATE "Inventory" SET "reserved"="reserved"+${item.quantity}, "updatedAt"=CURRENT_TIMESTAMP WHERE "merchantId"=${item.merchantId}::uuid AND "skuId"=${item.skuId}::uuid AND "onHand"-"reserved">=${item.quantity}`;
    if(reserved!==1)throw new ConflictException('库存不足，请重新选择');
    const group=groups.get(item.merchantId)??[];group.push(item);groups.set(item.merchantId,group);
   }
   for(const [merchantId,items] of groups){
    const totalFen=items.reduce((sum,i)=>sum+i.quantity*i.sku.priceFen,0);
    if(totalFen>2147483647)throw new ConflictException('订单金额超过上限');
    const order=await tx.order.create({data:{merchantId,checkoutId:checkout.id,totalFen,shippingAddress,expiresAt:new Date(Date.now()+15*60*1000)}});
    await tx.orderItem.createMany({data:items.map(i=>({merchantId,orderId:order.id,skuId:i.skuId,title:i.sku.product.title,skuName:i.sku.name,priceFen:i.sku.priceFen,quantity:i.quantity}))});
   }
   await tx.cartItem.deleteMany({where:{userId:user.userId,OR:cart.map(i=>({merchantId:i.merchantId,skuId:i.skuId}))}});
   return tx.checkout.findUniqueOrThrow({where:{id:checkout.id},include:orderInclude});
  },{isolationLevel:Prisma.TransactionIsolationLevel.Serializable});}catch(e){
   if(isWriteConflict(e)){
    const previous=await this.db.checkout.findUnique({where:{userId_requestKey:key},include:orderInclude});if(previous)return previous;
   }conflict(e);
  }
 }
 @Get('merchant/:merchantId/orders') async merchantOrders(@CurrentUser() user:Identity,@Param('merchantId',ParseUUIDPipe) merchantId:string){
  await this.permissions.merchant(user,merchantId,['OWNER','MANAGER','STAFF']);
  return this.db.order.findMany({where:{merchantId},select:{id:true,status:true,totalFen:true,createdAt:true,expiresAt:true,items:{select:{id:true,title:true,skuName:true,quantity:true,priceFen:true}}},orderBy:{createdAt:'desc'},take:100});
 }
 @Get('orders') orders(@CurrentUser() user:Identity){return this.db.order.findMany({where:{checkout:{userId:user.userId}},include:{items:true,merchant:{select:{name:true}}},take:100,orderBy:{createdAt:'desc'}});}
 @Post('orders/:id/cancel') async cancel(@CurrentUser() user:Identity,@Param('id',ParseUUIDPipe) id:string){
  try{return await this.db.$transaction(async tx=>{
   const order=await tx.order.findFirst({where:{id,checkout:{userId:user.userId}},include:{items:true}});
   if(!order)throw new NotFoundException('订单不存在');
   if(order.status==='CANCELLED')return {ok:true};
   const change=await tx.order.updateMany({where:{id,status:'PENDING_PAYMENT'},data:{status:'CANCELLED'}});
   if(change.count!==1)throw new ConflictException('订单已变化');
   for(const item of order.items){
    const result=await tx.inventory.updateMany({where:{merchantId:item.merchantId,skuId:item.skuId,reserved:{gte:item.quantity}},data:{reserved:{decrement:item.quantity}}});
    if(result.count!==1)throw new ConflictException('预留库存状态异常');
   }
   return {ok:true};
  },{isolationLevel:Prisma.TransactionIsolationLevel.Serializable});}catch(e){conflict(e);}
 }
}
