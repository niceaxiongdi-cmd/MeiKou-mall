import { Body, Controller, Get, Post, Patch, Param, ParseUUIDPipe, UseGuards, ForbiddenException, BadRequestException, NotFoundException, ConflictException } from '@nestjs/common';
import { ApiTags, ApiBearerAuth } from '@nestjs/swagger';
import { Prisma } from '@ai-mall/database';
import { AuthGuard, CurrentUser } from '../auth/auth.guard';
import { Identity } from '../auth/auth.service';
import { DatabaseService } from '../database.service';
import { PermissionsService } from './permissions.service';
import { MerchantDto, ReviewDto, MemberDto } from './merchants.dto';
import { conflict } from '../common/prisma-error';
@ApiTags('merchants') @ApiBearerAuth() @UseGuards(AuthGuard) @Controller('merchants')
export class MerchantsController {
 constructor(private readonly db:DatabaseService,private readonly permissions:PermissionsService){}
 @Post() async apply(@CurrentUser() user:Identity,@Body() dto:MerchantDto){
  try {return await this.db.merchant.create({data:{...dto,members:{create:{userId:user.userId,role:'OWNER'}}}});} catch(e){conflict(e,'店铺标识已被使用');}
 }
 @Get('mine') mine(@CurrentUser() user:Identity){return this.db.merchantMember.findMany({where:{userId:user.userId},select:{role:true,merchant:true},take:100});}
 @Get('review') list(@CurrentUser() user:Identity){this.permissions.platform(user);return this.db.merchant.findMany({orderBy:{createdAt:'desc'},take:100});}
 @Patch(':id/review') async review(@CurrentUser() user:Identity,@Param('id',ParseUUIDPipe) id:string,@Body() dto:ReviewDto){
  this.permissions.platform(user);
  if(dto.status==='PENDING')throw new BadRequestException('不能直接恢复为待审核');
  if(['REJECTED','SUSPENDED'].includes(dto.status)&&!dto.note?.trim())throw new BadRequestException('请填写审核原因');
  try{return await this.db.$transaction(async tx=>{
   const m=await tx.merchant.findUnique({where:{id}});if(!m)throw new NotFoundException();
   const allowed:Record<string,string[]>={PENDING:['ACTIVE','REJECTED'],ACTIVE:['SUSPENDED'],SUSPENDED:['ACTIVE'],REJECTED:[]};
   if(!allowed[m.status]?.includes(dto.status))throw new ConflictException('无效的商户状态变更');
   const changed=await tx.merchant.updateMany({where:{id,status:m.status},data:{status:dto.status,reviewNote:dto.note??null}});
   if(changed.count!==1)throw new ConflictException('状态已变化');
   await tx.merchantAudit.create({data:{merchantId:id,actorId:user.userId,fromStatus:m.status,toStatus:dto.status,note:dto.note}});
   return tx.merchant.findUniqueOrThrow({where:{id}});
  },{isolationLevel:Prisma.TransactionIsolationLevel.Serializable});}catch(e){conflict(e);}
 }
 @Patch(':id/resubmit') async resubmit(@CurrentUser() user:Identity,@Param('id',ParseUUIDPipe) id:string,@Body() dto:MerchantDto){
  try{return await this.db.$transaction(async tx=>{
   await this.permissions.merchant(user,id,['OWNER'],tx,false);
   const updated=await tx.merchant.updateMany({where:{id,status:'REJECTED'},data:{...dto,status:'PENDING',reviewNote:null}});
   if(updated.count!==1)throw new ConflictException('仅驳回申请可以重新提交');
   await tx.merchantAudit.create({data:{merchantId:id,actorId:user.userId,fromStatus:'REJECTED',toStatus:'PENDING'}});
   return tx.merchant.findUniqueOrThrow({where:{id}});
  },{isolationLevel:Prisma.TransactionIsolationLevel.Serializable});}catch(e){conflict(e);}
 }
 @Post(':id/members') async addMember(@CurrentUser() user:Identity,@Param('id',ParseUUIDPipe) id:string,@Body() dto:MemberDto){
  if(dto.role==='OWNER'||dto.userId===user.userId)throw new ForbiddenException('不能通过该接口变更店主');
  try{return await this.db.$transaction(async tx=>{
   await this.permissions.merchant(user,id,['OWNER'],tx);
   if(!await tx.user.findUnique({where:{id:dto.userId},select:{id:true}}))throw new NotFoundException('用户不存在');
   return tx.merchantMember.create({data:{merchantId:id,...dto}});
  },{isolationLevel:Prisma.TransactionIsolationLevel.Serializable});}catch(e){conflict(e,'该用户已是成员或状态已变化');}
 }
}
