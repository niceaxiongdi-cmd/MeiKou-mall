import {createClient} from '@ai-mall/api-client';
export const API=(process.env.NEXT_PUBLIC_API_URL||'http://localhost:4000/api').replace(/\/$/,'');
export const client=createClient(API,undefined,'storefront');
export function request<T>(path:string,token?:string,method='GET',body?:unknown):Promise<T>{
 return client.request<T>(path,{authenticated:!!token,method,body});
}
