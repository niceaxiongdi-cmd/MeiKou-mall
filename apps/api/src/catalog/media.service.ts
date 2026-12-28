import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Client } from 'minio';
@Injectable()
export class MediaService {
 private readonly client:Client;
 private readonly bucket='product-media';
 constructor(config:ConfigService){
  const url=new URL(config.getOrThrow<string>('MINIO_ENDPOINT'));
  this.client=new Client({endPoint:url.hostname,port:Number(url.port||(url.protocol==='https:'?443:80)),useSSL:url.protocol==='https:',accessKey:config.getOrThrow('MINIO_ROOT_USER'),secretKey:config.getOrThrow('MINIO_ROOT_PASSWORD')});
 }
 async put(key:string,buffer:Buffer,mime:string){
  try{
   if(!await this.client.bucketExists(this.bucket)){
    try{await this.client.makeBucket(this.bucket);}catch(e){if(!await this.client.bucketExists(this.bucket))throw e;}
   }
   await this.client.putObject(this.bucket,key,buffer,buffer.length,{'Content-Type':mime});
  }catch{throw new ServiceUnavailableException('媒体存储暂不可用');}
 }
 async get(key:string){
  try{return await this.client.getObject(this.bucket,key);}catch{throw new ServiceUnavailableException('图片暂不可用');}
 }
 async remove(key:string){try{await this.client.removeObject(this.bucket,key);}catch{/* orphan cleanup is a later maintenance task */}}
}
