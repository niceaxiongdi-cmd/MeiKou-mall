import { ForbiddenException, Injectable } from '@nestjs/common';
import { Prisma, MerchantRole } from '@ai-mall/database';
import { DatabaseService } from '../database.service';
import { Identity } from '../auth/auth.service';
@Injectable()
export class PermissionsService {
 constructor(private readonly db:DatabaseService){}
 platform(user:Identity){if(user.role!=='PLATFORM_ADMIN')throw new ForbiddenException('需要平台管理员权限');}
 async merchant(user:Identity,merchantId:string,roles:MerchantRole[],client:Prisma.TransactionClient=this.db,active=true){
   const membership=await client.merchantMember.findUnique({where:{merchantId_userId:{merchantId,userId:user.userId}},include:{merchant:true}});
   if(!membership||!roles.includes(membership.role)||(active&&membership.merchant.status!=='ACTIVE'))throw new ForbiddenException('没有该商户的操作权限');
   return membership;
 }
}
