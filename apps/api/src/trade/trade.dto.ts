import { IsUUID, IsInt, Min, Max, IsOptional, IsArray, ArrayMinSize, ArrayMaxSize, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';
export class CartDto {
 @IsUUID() merchantId!:string;
 @IsUUID() skuId!:string;
 @IsInt() @Min(0) @Max(99) quantity!:number;
}
export class CartSelectionDto {@IsUUID() merchantId!:string; @IsUUID() skuId!:string; @IsInt() @Min(1) @Max(99) quantity!:number; @IsInt() @Min(0) @Max(10000000) priceFen!:number;}
export class CheckoutDto {
 @IsUUID() requestKey!:string;
 @IsOptional() @IsArray() @ArrayMinSize(1) @ArrayMaxSize(50) @ValidateNested({each:true}) @Type(()=>CartSelectionDto) items?:CartSelectionDto[];
}
