import { Body, Controller, Get, Post, Ip, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AuthService, Identity } from './auth.service';
import { AuthGuard, CurrentUser } from './auth.guard';
import { CredentialsDto, RefreshDto } from './auth.dto';
import { DatabaseService } from '../database.service';
@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(private readonly auth:AuthService,private readonly db:DatabaseService){}
  @Post('register') register(@Body() dto:CredentialsDto,@Ip() ip:string){return this.auth.register(dto,ip);}
  @Post('login') login(@Body() dto:CredentialsDto,@Ip() ip:string){return this.auth.login(dto,ip);}
  @Post('refresh') refresh(@Body() dto:RefreshDto,@Ip() ip:string){return this.auth.refresh(dto.refreshToken,ip);}
  @Get('me') @UseGuards(AuthGuard) @ApiBearerAuth()
  me(@CurrentUser() identity:Identity){return this.db.user.findUniqueOrThrow({where:{id:identity.userId},select:{id:true,phone:true,role:true,memberships:{select:{role:true,merchant:{select:{id:true,name:true,status:true,slug:true}}}}}});}
  @Post('logout') @UseGuards(AuthGuard) @ApiBearerAuth()
  logout(@CurrentUser() identity:Identity){return this.auth.logout(identity);}
}
