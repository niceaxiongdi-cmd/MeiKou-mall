import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { AuthGuard } from './auth.guard';
@Module({
 imports:[JwtModule.registerAsync({inject:[ConfigService],useFactory:(config:ConfigService)=>{
  const secret=config.getOrThrow<string>('JWT_SECRET');
  if(secret.length<32 || /^CHANGE/.test(secret)) throw new Error('Generate JWT_SECRET with pnpm setup first');
  return {secret,signOptions:{algorithm:'HS256'}};
 }})],
 controllers:[AuthController],providers:[AuthService,AuthGuard],exports:[AuthGuard,AuthService]
})
export class AuthModule {}
