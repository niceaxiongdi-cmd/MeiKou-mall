export interface Tokens { accessToken:string;refreshToken?:string;expiresIn?:number }
export class ApiError extends Error {status:number;constructor(status:number,message:string)}
export function parseFen(value:string):number;
export interface ApiClient {
 request<T>(path:string,options?:{method?:string;body?:unknown;authenticated?:boolean}):Promise<T>;
 setSession(value:Tokens|null):void;
 getSession():Tokens|null;
 restoreSession():Promise<Tokens|null>;
 subscribe(cb:()=>void):()=>void;
 logout():Promise<void>;
}
export function createClient(base:string,fetcher?:typeof fetch,browserApp?:'storefront'|'admin'):ApiClient;
