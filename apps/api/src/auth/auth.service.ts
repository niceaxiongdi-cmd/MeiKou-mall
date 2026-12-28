import { Injectable, UnauthorizedException, HttpException, HttpStatus, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import Redis from 'ioredis';
import { randomBytes, randomUUID, createHash } from 'node:crypto';
import { DatabaseService } from '../database.service';
import { hashPassword, verifyPassword } from '../common/password';
import { conflict } from '../common/prisma-error';
import { CredentialsDto } from './auth.dto';
const SESSION_TTL = 60*60*24*7;
const digest = (value:string)=>createHash('sha256').update(value).digest('hex');
export type Identity = { userId:string; role:'CUSTOMER'|'PLATFORM_ADMIN'; sid:string };
@Injectable()
export class AuthService implements OnModuleDestroy {
  private readonly redis: Redis;
  constructor(private readonly db:DatabaseService, private readonly jwt:JwtService, config:ConfigService) {
    this.redis = new Redis(config.getOrThrow<string>('REDIS_URL'),{maxRetriesPerRequest:1,connectTimeout:3000,lazyConnect:true});
  }
  async onModuleDestroy(){ this.redis.disconnect(); }
  async limit(key:string, max:number) {
    const count = Number(await this.redis.eval("local n=redis.call('INCR',KEYS[1]); if n==1 then redis.call('EXPIRE',KEYS[1],ARGV[1]) end; return n",1,'auth:limit:'+digest(key),60));
    if(count>max) throw new HttpException('请求过多，请稍后重试',HttpStatus.TOO_MANY_REQUESTS);
  }
  async register(dto:CredentialsDto, ip:string) {
    await this.limit('register:'+ip,5);
    try {
      const user = await this.db.user.create({data:{phone:dto.phone,passwordHash:await hashPassword(dto.password)},select:{id:true,phone:true,role:true}});
      return this.issue(user.id);
    } catch(error){ conflict(error,'无法注册，请检查账号或直接登录'); }
  }
  async login(dto:CredentialsDto,ip:string) {
    await this.limit('login:ip:'+ip,20);
    await this.limit('login:account:'+dto.phone,8);
    const user=await this.db.user.findUnique({where:{phone:dto.phone}});
    if(!await verifyPassword(dto.password,user?.passwordHash??null) || !user) throw new UnauthorizedException('账号或密码错误');
    return this.issue(user.id);
  }
  private async tokens(userId:string,sid:string,secret:string) {
    return {accessToken:await this.jwt.signAsync({sub:userId,sid},{expiresIn:'15m'}),refreshToken:sid+'.'+secret,expiresIn:900};
  }
  private async issue(userId:string) {
    const sid=randomUUID(),secret=randomBytes(32).toString('hex');
    await this.redis.set('auth:session:'+sid,userId+':'+digest(secret),'EX',SESSION_TTL);
    return this.tokens(userId,sid,secret);
  }
  async authenticate(token:string):Promise<Identity> {
    let payload:{sub:string;sid:string};
    try { payload=await this.jwt.verifyAsync(token,{algorithms:['HS256']}); } catch { throw new UnauthorizedException('登录已过期'); }
    if(typeof payload.sub!=='string'||typeof payload.sid!=='string') throw new UnauthorizedException();
    const value=await this.redis.get('auth:session:'+payload.sid);
    if(!value?.startsWith(payload.sub+':')) throw new UnauthorizedException('会话已失效');
    const user=await this.db.user.findUnique({where:{id:payload.sub},select:{role:true}});
    if(!user) throw new UnauthorizedException();
    return {userId:payload.sub,role:user.role,sid:payload.sid};
  }
  async refresh(raw:string,ip:string) {
    await this.limit('refresh:'+ip,30);
    const [sid,old]=raw.split('.');
    if(!sid||!old) throw new UnauthorizedException();
    const secret=randomBytes(32).toString('hex');
    const userId=await this.redis.eval("local v=redis.call('GET',KEYS[1]); if not v then return false end; local p=string.find(v,':'); if string.sub(v,p+1)~=ARGV[1] then return false end; local u=string.sub(v,1,p-1); redis.call('SET',KEYS[1],u..':'..ARGV[2],'KEEPTTL'); return u",1,'auth:session:'+sid,digest(old),digest(secret));
    if(typeof userId!=='string') throw new UnauthorizedException('刷新令牌无效');
    return this.tokens(userId,sid,secret);
  }
  async logout(identity:Identity){ await this.redis.del('auth:session:'+identity.sid); return {ok:true}; }
}
