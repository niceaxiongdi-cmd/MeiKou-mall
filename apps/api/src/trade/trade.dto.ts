import { IsUUID, IsInt, Min, Max, IsOptional, IsArray, ArrayMinSize, ArrayMaxSize, ValidateNested, IsString, Length, Matches, IsNumber, ValidateIf } from 'class-validator';
import { Transform, Type } from 'class-transformer';
import { ApiPropertyOptional } from '@nestjs/swagger';
export class CartDto {
 @IsUUID() merchantId!:string;
 @IsUUID() skuId!:string;
 @IsInt() @Min(0) @Max(99) quantity!:number;
}
export class CartSelectionDto {@IsUUID() merchantId!:string; @IsUUID() skuId!:string; @IsInt() @Min(1) @Max(99) quantity!:number; @IsInt() @Min(0) @Max(10000000) priceFen!:number;}
export class CheckoutDto {
 @IsUUID() requestKey!:string;
 @ApiPropertyOptional({ format: 'uuid', description: '新订单必填，重放既有订单可以省略' })
 @IsOptional() @IsUUID() addressId?:string;
 @IsOptional() @IsArray() @ArrayMinSize(1) @ArrayMaxSize(50) @ValidateNested({each:true}) @Type(()=>CartSelectionDto) items?:CartSelectionDto[];
}

export class ShippingAddressDto {
 @Transform(({ value }) => typeof value === 'string' ? value.trim() : value)
 @IsString() @Length(1, 60) recipient!: string;

 @Transform(({ value }) => typeof value === 'string' ? value.trim() : value)
 @IsString() @Matches(/^1[3-9][0-9]{9}$/) phone!: string;

 @Transform(({ value }) => typeof value === 'string' ? value.trim() : value)
 @IsString() @Length(1, 120) region!: string;

 @Transform(({ value }) => typeof value === 'string' ? value.trim() : value)
 @IsString() @Length(1, 200) addressLine!: string;

 @ValidateIf((address: ShippingAddressDto) => address.longitude != null || address.latitude != null)
 @IsNumber() @Min(-180) @Max(180) longitude?: number | null;

 @ValidateIf((address: ShippingAddressDto) => address.longitude != null || address.latitude != null)
 @IsNumber() @Min(-90) @Max(90) latitude?: number | null;
}
