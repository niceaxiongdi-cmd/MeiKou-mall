import { CanActivate, ExecutionContext, Injectable, UnauthorizedException, createParamDecorator } from '@nestjs/common';
import { AuthService, Identity } from './auth.service';
type Request = {headers:{authorization?:string};identity?:Identity};
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(private readonly auth:AuthService){}
  async canActivate(context:ExecutionContext){
    const req=context.switchToHttp().getRequest<Request>();
    const header=req.headers.authorization;
    if(!header?.startsWith('Bearer ')) throw new UnauthorizedException('请先登录');
    req.identity=await this.auth.authenticate(header.slice(7));
    return true;
  }
}
export const CurrentUser=createParamDecorator((_data:unknown,context:ExecutionContext)=>context.switchToHttp().getRequest<Request>().identity);
