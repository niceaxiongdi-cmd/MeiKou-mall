import { Controller, Post, Get, Param, ParseUUIDPipe, UseGuards, UseInterceptors, UploadedFile, BadRequestException, NotFoundException, StreamableFile, Header } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiTags, ApiBearerAuth, ApiConsumes, ApiBody } from '@nestjs/swagger';
import { randomUUID } from 'node:crypto';
import { AuthGuard, CurrentUser } from '../auth/auth.guard';
import { Identity } from '../auth/auth.service';
import { DatabaseService } from '../database.service';
import { PermissionsService } from '../merchants/permissions.service';
import { MediaService } from './media.service';
type Upload={buffer:Buffer;size:number;mimetype:string};
function actualMime(b:Buffer){
 if(b.length>=3&&b[0]===0xff&&b[1]===0xd8&&b[2]===0xff)return 'image/jpeg';
 if(b.length>=8&&b.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])))return 'image/png';
 if(b.length>=12&&b.toString('ascii',0,4)==='RIFF'&&b.toString('ascii',8,12)==='WEBP')return 'image/webp';
 return null;
}
@ApiTags('media') @Controller('media')
export class MediaController {
 constructor(private readonly db:DatabaseService,private readonly permissions:PermissionsService,private readonly media:MediaService){}
 @Post('merchant/:merchantId/products/:id') @ApiBearerAuth() @UseGuards(AuthGuard)
 @ApiConsumes('multipart/form-data') @ApiBody({schema:{type:'object',properties:{file:{type:'string',format:'binary'}}}})
 @UseInterceptors(FileInterceptor('file',{limits:{fileSize:5*1024*1024,files:1}}))
 async upload(@CurrentUser() user:Identity,@Param('merchantId',ParseUUIDPipe) merchantId:string,@Param('id',ParseUUIDPipe) id:string,@UploadedFile() file?:Upload){
  await this.permissions.merchant(user,merchantId,['OWNER','MANAGER']);
  const product=await this.db.product.findUnique({where:{merchantId_id:{merchantId,id}}});
  if(!product)throw new NotFoundException('商品不存在');
  const mime=file?.buffer?actualMime(file.buffer):null;
  if(!file||!mime||mime!==file.mimetype)throw new BadRequestException('仅允许 JPEG、PNG、WebP 图片，最大 5MB');
  const key=merchantId+'/'+id+'/'+randomUUID();
  await this.media.put(key,file.buffer,mime);
  try{await this.db.$transaction(async tx=>{
   await this.permissions.merchant(user,merchantId,['OWNER','MANAGER'],tx);
   await tx.product.update({where:{merchantId_id:{merchantId,id}},data:{imageKey:key,imageMime:mime}});
  });}catch(e){await this.media.remove(key);throw e;}
  return {imagePath:'/api/media/products/'+id};
 }
 @Get('products/:id') @Header('Cache-Control','no-store') @Header('X-Content-Type-Options','nosniff')
 async view(@Param('id',ParseUUIDPipe) id:string){
  const product=await this.db.product.findFirst({where:{id,status:'PUBLISHED',merchant:{status:'ACTIVE'}},select:{imageKey:true,imageMime:true}});
  if(!product?.imageKey||!product.imageMime)throw new NotFoundException('图片不存在');
  return new StreamableFile(await this.media.get(product.imageKey),{type:product.imageMime,disposition:'inline'});
 }
}
