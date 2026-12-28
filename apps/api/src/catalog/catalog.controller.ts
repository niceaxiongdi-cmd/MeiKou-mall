import { Body, Controller, Get, Post, Patch, Param, ParseUUIDPipe, Query, UseGuards, NotFoundException, ConflictException } from '@nestjs/common';
import { ApiTags, ApiBearerAuth } from '@nestjs/swagger';
import { Prisma } from '@ai-mall/database';
import { DatabaseService } from '../database.service';
import { PermissionsService } from '../merchants/permissions.service';
import { AuthGuard, CurrentUser } from '../auth/auth.guard';
import { Identity } from '../auth/auth.service';
import { CreateProductDto, ProductDetailsDto, EditSkuDto, SkuDto, ProductStateDto, StockDto } from './catalog.dto';
import { conflict } from '../common/prisma-error';
const publicSelect={id:true,title:true,slug:true,description:true,category:true,imageKey:true,merchant:{select:{id:true,name:true,slug:true}},skus:{where:{active:true},select:{id:true,name:true,priceFen:true,inventory:{select:{onHand:true,reserved:true}}}}} satisfies Prisma.ProductSelect;
type PublicProduct=Prisma.ProductGetPayload<{select:typeof publicSelect}>;
function expose(p:PublicProduct){const {imageKey,...rest}=p;return {...rest,imagePath:imageKey?'/api/media/products/'+p.id:null,skus:p.skus.map(({inventory,...sku})=>({...sku,available:Math.max(0,(inventory?.onHand??0)-(inventory?.reserved??0))>0}))};}
@ApiTags('catalog') @Controller('catalog')
export class CatalogController {
 constructor(private readonly db:DatabaseService,private readonly permissions:PermissionsService){}
 @Get() async list(@Query('q') q?:string){
  const term=typeof q==='string'?q.trim().slice(0,80):'';
  const products=await this.db.product.findMany({where:{status:'PUBLISHED',merchant:{status:'ACTIVE'},...(term?{OR:[{title:{contains:term,mode:'insensitive'}},{category:{contains:term,mode:'insensitive'}},{merchant:{name:{contains:term,mode:'insensitive'}}}]}:{})},select:publicSelect,orderBy:{createdAt:'desc'},take:60});
  return products.map(expose);
 }
 @Get('shops') async shops(){
  return this.db.merchant.findMany({where:{status:'ACTIVE'},select:{id:true,name:true,slug:true,description:true},orderBy:{createdAt:'desc'},take:60});
 }
 @Get('shops/:slug') async shop(@Param('slug') slug:string){
  const shop=await this.db.merchant.findFirst({where:{slug,status:'ACTIVE'},select:{id:true,name:true,slug:true,description:true,products:{where:{status:'PUBLISHED'},select:publicSelect,take:60,orderBy:{createdAt:'desc'}}}});
  if(!shop)throw new NotFoundException('店铺不存在或暂停营业');
  return {...shop,products:shop.products.map(expose)};
 }
 @Get(':id') async detail(@Param('id',ParseUUIDPipe) id:string){
  const product=await this.db.product.findFirst({where:{id,status:'PUBLISHED',merchant:{status:'ACTIVE'}},select:publicSelect});
  if(!product)throw new NotFoundException('商品不存在或已下架');return expose(product);
 }
 @Get('merchant/:merchantId/products') @UseGuards(AuthGuard) @ApiBearerAuth()
 async merchantProducts(@CurrentUser() user:Identity,@Param('merchantId',ParseUUIDPipe) merchantId:string){
  await this.permissions.merchant(user,merchantId,['OWNER','MANAGER','STAFF']);
  return this.db.product.findMany({where:{merchantId},include:{skus:{include:{inventory:true}}},take:100,orderBy:{createdAt:'desc'}});
 }
 @Post('merchant/:merchantId/products') @UseGuards(AuthGuard) @ApiBearerAuth()
 async create(@CurrentUser() user:Identity,@Param('merchantId',ParseUUIDPipe) merchantId:string,@Body() dto:CreateProductDto){
  try{return await this.db.$transaction(async tx=>{
   await this.permissions.merchant(user,merchantId,['OWNER','MANAGER'],tx);
   const p=await tx.product.create({data:{merchantId,title:dto.title,slug:dto.slug,category:dto.category,description:dto.description}});
   for(const s of dto.skus){
    const sku=await tx.sku.create({data:{merchantId,productId:p.id,code:s.code,name:s.name,priceFen:s.priceFen}});
    await tx.inventory.create({data:{merchantId,skuId:sku.id,onHand:s.onHand}});
   }
   return tx.product.findUniqueOrThrow({where:{id:p.id},include:{skus:{include:{inventory:true}}}});
  },{isolationLevel:Prisma.TransactionIsolationLevel.Serializable});}catch(e){conflict(e,'商品或 SKU 编码已存在，或状态发生变化');}
 }
 @Patch('merchant/:merchantId/products/:id') @UseGuards(AuthGuard) @ApiBearerAuth()
 async edit(@CurrentUser() user:Identity,@Param('merchantId',ParseUUIDPipe) merchantId:string,@Param('id',ParseUUIDPipe) id:string,@Body() dto:ProductDetailsDto){
  try{return await this.db.$transaction(async tx=>{
   await this.permissions.merchant(user,merchantId,['OWNER','MANAGER'],tx);
   if(!await tx.product.findUnique({where:{merchantId_id:{merchantId,id}},select:{id:true}}))throw new NotFoundException('商品不存在');
   return tx.product.update({where:{merchantId_id:{merchantId,id}},data:{title:dto.title,slug:dto.slug,category:dto.category??null,description:dto.description??null}});
  },{isolationLevel:Prisma.TransactionIsolationLevel.Serializable});}catch(e){conflict(e);}
 }
 @Post('merchant/:merchantId/products/:id/skus') @UseGuards(AuthGuard) @ApiBearerAuth()
 async addSku(@CurrentUser() user:Identity,@Param('merchantId',ParseUUIDPipe) merchantId:string,@Param('id',ParseUUIDPipe) id:string,@Body() dto:SkuDto){
  try{return await this.db.$transaction(async tx=>{
   await this.permissions.merchant(user,merchantId,['OWNER','MANAGER'],tx);
   if(!await tx.product.findUnique({where:{merchantId_id:{merchantId,id}},select:{id:true}}))throw new NotFoundException('商品不存在');
   if(await tx.sku.count({where:{merchantId,productId:id}})>=30)throw new ConflictException('最多允许30个规格（含已停用）');
   const s=await tx.sku.create({data:{merchantId,productId:id,code:dto.code,name:dto.name,priceFen:dto.priceFen}});
   await tx.inventory.create({data:{merchantId,skuId:s.id,onHand:dto.onHand}});return s;
  },{isolationLevel:Prisma.TransactionIsolationLevel.Serializable});}catch(e){conflict(e);}
 }
 @Patch('merchant/:merchantId/products/:id/skus/:skuId') @UseGuards(AuthGuard) @ApiBearerAuth()
 async editSku(@CurrentUser() user:Identity,@Param('merchantId',ParseUUIDPipe) merchantId:string,@Param('id',ParseUUIDPipe) id:string,@Param('skuId',ParseUUIDPipe) skuId:string,@Body() dto:EditSkuDto){
  try{return await this.db.$transaction(async tx=>{
   await this.permissions.merchant(user,merchantId,['OWNER','MANAGER'],tx);
   const sku=await tx.sku.findFirst({where:{id:skuId,merchantId,productId:id},include:{product:{select:{status:true}}}});
   if(!sku)throw new NotFoundException('规格不存在');
   if(sku.active&&!dto.active&&sku.product.status==='PUBLISHED'&&await tx.sku.count({where:{merchantId,productId:id,active:true}})<=1)throw new ConflictException('已发布商品至少保留一个启用规格；请先下架商品');
   return tx.sku.update({where:{merchantId_id:{merchantId,id:skuId}},data:{name:dto.name,priceFen:dto.priceFen,active:dto.active}});
  },{isolationLevel:Prisma.TransactionIsolationLevel.Serializable});}catch(e){conflict(e);}
 }
 @Patch('merchant/:merchantId/products/:id/status') @UseGuards(AuthGuard) @ApiBearerAuth()
 async status(@CurrentUser() user:Identity,@Param('merchantId',ParseUUIDPipe) merchantId:string,@Param('id',ParseUUIDPipe) id:string,@Body() dto:ProductStateDto){
  try{return await this.db.$transaction(async tx=>{
   await this.permissions.merchant(user,merchantId,['OWNER','MANAGER'],tx);
   const p=await tx.product.findUnique({where:{merchantId_id:{merchantId,id}},include:{skus:{where:{active:true}}}});
   if(!p)throw new NotFoundException('商品不存在');
   if(dto.status==='PUBLISHED'&&!p.skus.length)throw new ConflictException('至少需要一个启用规格');
   return tx.product.update({where:{merchantId_id:{merchantId,id}},data:{status:dto.status}});
  },{isolationLevel:Prisma.TransactionIsolationLevel.Serializable});}catch(e){conflict(e);}
 }
 @Patch('merchant/:merchantId/stock/:skuId') @UseGuards(AuthGuard) @ApiBearerAuth()
 async stock(@CurrentUser() user:Identity,@Param('merchantId',ParseUUIDPipe) merchantId:string,@Param('skuId',ParseUUIDPipe) skuId:string,@Body() dto:StockDto){
  try{return await this.db.$transaction(async tx=>{
   await this.permissions.merchant(user,merchantId,['OWNER','MANAGER'],tx);
   const result=await tx.inventory.updateMany({where:{merchantId,skuId,reserved:{lte:dto.onHand}},data:{onHand:dto.onHand}});
   if(result.count!==1)throw new ConflictException('库存不存在或新库存小于预留量');
   return tx.inventory.findUniqueOrThrow({where:{merchantId_skuId:{merchantId,skuId}}});
  },{isolationLevel:Prisma.TransactionIsolationLevel.Serializable});}catch(e){conflict(e);}
 }
}
