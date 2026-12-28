import { IsString, Length, Matches, IsOptional, IsEnum, IsUUID } from 'class-validator';
import { MerchantRole, MerchantStatus } from '@ai-mall/database';
export class MerchantDto {
 @IsString() @Length(2,60) name!:string;
 @IsString() @Matches(/^[a-z0-9][a-z0-9-]{2,39}$/) slug!:string;
 @IsOptional() @IsString() @Length(0,500) description?:string;
}
export class ReviewDto {
 @IsEnum(MerchantStatus) status!:MerchantStatus;
 @IsOptional() @IsString() @Length(0,500) note?:string;
}
export class MemberDto {
 @IsUUID() userId!:string;
 @IsEnum(MerchantRole) role!:MerchantRole;
}
