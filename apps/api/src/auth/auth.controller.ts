import { Body, Controller, Get, Header, Headers, Post, Ip, Res, UnauthorizedException, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AuthService, Identity, SESSION_TTL } from './auth.service';
import { AuthGuard, CurrentUser } from './auth.guard';
import { CredentialsDto, LoginDto, RefreshDto } from './auth.dto';
import { DatabaseService } from '../database.service';

type CookieResponse = { append(name:string,value:string):void };
type SessionTokens = Awaited<ReturnType<AuthService['login']>>;

function browserCookie(app:string|undefined) {
  if(app==='storefront'||app==='admin')return `ai_mall_${app}_session`;
}

function readCookie(header:string|undefined,name:string) {
  const prefix=name+'=';
  return header?.split(';').map(part=>part.trim()).find(part=>part.startsWith(prefix))?.slice(prefix.length);
}

function writeCookie(response:CookieResponse,name:string,value:string,maxAge:number) {
  const secure=process.env.NODE_ENV==='production'?'; Secure':'';
  response.append('Set-Cookie',`${name}=${value}; Path=/api/auth/session; Max-Age=${maxAge}; HttpOnly; SameSite=Strict${secure}`);
}

function signInResponse(tokens:SessionTokens,app:string|undefined,response:CookieResponse) {
  const cookie=browserCookie(app);
  if(!cookie)return tokens;
  const {refreshToken,...access}=tokens;
  writeCookie(response,cookie,refreshToken,SESSION_TTL);
  return access;
}

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(private readonly auth:AuthService,private readonly db:DatabaseService){}
  @Post('register') @Header('Cache-Control','no-store')
  async register(@Body() dto:CredentialsDto,@Ip() ip:string,@Headers('x-ai-mall-app') app:string|undefined,@Res({passthrough:true}) response:CookieResponse){
    return signInResponse(await this.auth.register(dto,ip),app,response);
  }
  @Post('login') @Header('Cache-Control','no-store')
  async login(@Body() dto:LoginDto,@Ip() ip:string,@Headers('x-ai-mall-app') app:string|undefined,@Res({passthrough:true}) response:CookieResponse){
    return signInResponse(await this.auth.login(dto,ip),app,response);
  }
  @Post('refresh') refresh(@Body() dto:RefreshDto,@Ip() ip:string){return this.auth.refresh(dto.refreshToken,ip);}
  @Post('session') @Header('Cache-Control','no-store')
  resume(@Ip() ip:string,@Headers('x-ai-mall-app') app:string|undefined,@Headers('cookie') cookies:string|undefined){
    const name=browserCookie(app);
    if(!name)throw new UnauthorizedException('请先登录');
    return this.auth.resumeBrowserSession(readCookie(cookies,name),ip);
  }
  @Post('session/logout') @Header('Cache-Control','no-store')
  async endSession(@Headers('x-ai-mall-app') app:string|undefined,@Headers('cookie') cookies:string|undefined,@Res({passthrough:true}) response:CookieResponse){
    const name=browserCookie(app);
    if(!name)throw new UnauthorizedException('请先登录');
    await this.auth.endBrowserSession(readCookie(cookies,name));
    writeCookie(response,name,'',0);
    return {ok:true};
  }
  @Get('me') @UseGuards(AuthGuard) @ApiBearerAuth()
  me(@CurrentUser() identity:Identity){return this.db.user.findUniqueOrThrow({where:{id:identity.userId},select:{id:true,phone:true,role:true,memberships:{select:{role:true,merchant:{select:{id:true,name:true,status:true,slug:true}}}}}});}
  @Post('logout') @UseGuards(AuthGuard) @ApiBearerAuth()
  logout(@CurrentUser() identity:Identity){return this.auth.logout(identity);}
}
