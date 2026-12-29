import { IsString, Matches, Length } from 'class-validator';
export class CredentialsDto {
  @IsString() @Matches(/^1[3-9]\d{9}$/) phone!: string;
  @IsString() @Length(10,128) password!: string;
}
export class LoginDto {
  @IsString() @Matches(/^1[3-9]\d{9}$/) phone!: string;
  @IsString() @Length(1,128) password!: string;
}
export class RefreshDto {
  @IsString() @Matches(/^[a-f0-9-]{36}\.[a-f0-9]{64}$/) refreshToken!: string;
}
