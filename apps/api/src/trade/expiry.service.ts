import { Injectable, Logger, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { Prisma } from '@ai-mall/database';
import { DatabaseService } from '../database.service';
@Injectable()
export class ExpiryService implements OnModuleInit,OnModuleDestroy {
 private timer?:ReturnType<typeof setInterval>;
 private busy=false;
 private readonly logger=new Logger(ExpiryService.name);
 constructor(private readonly db:DatabaseService){}
 onModuleInit(){this.timer=setInterval(()=>void this.tick(),30000);this.timer.unref();}
 onModuleDestroy(){if(this.timer)clearInterval(this.timer);}
 private async tick(){
  if(this.busy)return;this.busy=true;
  try{
   const orders=await this.db.order.findMany({where:{status:'PENDING_PAYMENT',expiresAt:{lte:new Date()}},select:{id:true},take:100});
   for(const {id} of orders){
    try{await this.db.$transaction(async tx=>{
     const o=await tx.order.findUnique({where:{id},include:{items:true}});
     if(!o||o.status!=='PENDING_PAYMENT'||o.expiresAt>new Date())return;
     const result=await tx.order.updateMany({where:{id,status:'PENDING_PAYMENT'},data:{status:'CANCELLED'}});
     if(result.count!==1)return;
     for(const item of o.items){
      const r=await tx.inventory.updateMany({where:{merchantId:item.merchantId,skuId:item.skuId,reserved:{gte:item.quantity}},data:{reserved:{decrement:item.quantity}}});
      if(r.count!==1)throw new Error('Inventory reservation mismatch');
     }
    },{isolationLevel:Prisma.TransactionIsolationLevel.Serializable});}catch{this.logger.warn('Order expiry failed; retry scheduled');}
   }
  }catch{this.logger.warn('Order expiry database unavailable');}finally{this.busy=false;}
 }
}
