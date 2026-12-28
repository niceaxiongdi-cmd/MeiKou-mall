import { ArrayMinSize, ArrayMaxSize, IsArray, IsInt, IsOptional, IsString, Length, Matches, Max, Min, ValidateNested, IsEnum, IsBoolean } from 'class-validator';
import { Type } from 'class-transformer';
import { ProductStatus } from '@ai-mall/database';
export class SkuDto {
 @IsString() @Length(1,50) code!:string;
 @IsString() @Length(1,80) name!:string;
 @IsInt() @Min(0) @Max(10000000) priceFen!:number;
 @IsInt() @Min(0) @Max(1000000) onHand!:number;
}
export class ProductDetailsDto {
 @IsString() @Matches(/^[a-z0-9][a-z0-9-]{2,79}$/) slug!:string;
 @IsString() @Length(1,120) title!:string;
 @IsOptional() @IsString() @Length(0,60) category?:string;
 @IsOptional() @IsString() @Length(0,5000) description?:string;
}
export class CreateProductDto extends ProductDetailsDto {
 @IsArray() @ArrayMinSize(1) @ArrayMaxSize(30) @ValidateNested({each:true}) @Type(()=>SkuDto) skus!:SkuDto[];
}
export class EditSkuDto {
 @IsString() @Length(1,80) name!:string;
 @IsInt() @Min(0) @Max(10000000) priceFen!:number;
 @IsBoolean() active!:boolean;
}
export class ProductStateDto {@IsEnum(ProductStatus) status!:ProductStatus;}
export class StockDto {@IsInt() @Min(0) @Max(1000000) onHand!:number;}
