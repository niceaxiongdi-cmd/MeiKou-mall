export class ApiError extends Error {
 constructor(status,message){super(message);this.name='ApiError';this.status=status;}
}
export function parseFen(value){
 if(typeof value!=='string'||!/^\d{1,6}(?:\.\d{1,2})?$/.test(value.trim()))throw new Error('请输入最多两位小数的有效售价');
 const [whole,fraction='']=value.trim().split('.');const fen=Number(whole)*100+Number(fraction.padEnd(2,'0'));
 if(!Number.isSafeInteger(fen)||fen>10000000)throw new Error('售价超出开发版本限制');
 return fen;
}
export function createClient(base,fetcher=fetch,browserApp){
 let session=null,refreshing=null,revision=0;
 const listeners=new Set();
 function notify(){for(const cb of listeners)cb();}
 function setSession(value){revision++;session=value;refreshing=null;notify();}
 async function raw(path,method='GET',body,token){
  const form=typeof FormData!=='undefined'&&body instanceof FormData;
  const useCookie=browserApp&&['/auth/login','/auth/register','/auth/session','/auth/session/logout'].includes(path);
  let target=base.replace(/\/$/,'')+path;
  if(browserApp&&typeof window!=='undefined'&&['localhost','127.0.0.1'].includes(window.location.hostname)){
   const url=new URL(target,window.location.origin);
   // 开发环境的页面和 API 使用同一个回环主机名，确保浏览器按同站点处理 Cookie。
   if(['localhost','127.0.0.1'].includes(url.hostname))url.hostname=window.location.hostname;
   target=url.href;
  }
  const response=await fetcher(target,{
   method,...(useCookie?{credentials:'include'}:{}),
   headers:{...(useCookie?{'X-AI-Mall-App':browserApp}:{}),...(token?{Authorization:'Bearer '+token}:{}),...(body!==undefined&&!form?{'Content-Type':'application/json'}:{})},
   ...(body!==undefined?{body:form?body:JSON.stringify(body)}:{})
  });
  if(!response.ok){let message='请求失败 ('+response.status+')';try{const data=await response.json();if(data.message)message=Array.isArray(data.message)?data.message.join('；'):String(data.message);}catch{}throw new ApiError(response.status,message);}
  if(response.status===204)return undefined;
  return response.json();
 }
 async function refresh(failedAccess){
  if(!session&&!browserApp)throw new ApiError(401,'请先登录');
  if(session&&session.accessToken!==failedAccess)return session.accessToken;
  if(refreshing)return refreshing;
  const snapshot=session,version=revision;
  const pending=(async()=>{
   try{
    const next=browserApp?await raw('/auth/session','POST'):await raw('/auth/refresh','POST',{refreshToken:snapshot.refreshToken});
    if(revision!==version)throw new ApiError(401,'登录会话已切换');
    if(!next?.accessToken||(!browserApp&&!next?.refreshToken))throw new Error('无效登录响应');
    session=next;notify();return next.accessToken;
   }catch(error){if(revision===version&&error instanceof ApiError&&error.status===401)setSession(null);throw error;}
  })();
  refreshing=pending;
  try{return await pending;}finally{if(refreshing===pending)refreshing=null;}
 }
 async function restoreSession(){
  if(session||!browserApp)return session;
  try{await refresh(undefined);}
  catch(error){if(!(error instanceof ApiError)||error.status!==401)throw error;}
  return session;
 }
 async function request(path,{method='GET',body,authenticated=false}={}){
  if(!authenticated)return raw(path,method,body);
  const first=session?.accessToken,version=revision;
  if(!first)throw new ApiError(401,'请先登录');
  try{return await raw(path,method,body,first);}
  catch(error){
   if(!(error instanceof ApiError)||error.status!==401||revision!==version)throw error;
   const token=await refresh(first);
   if(revision!==version)throw new ApiError(401,'登录会话已切换');
   return raw(path,method,body,token);
  }
 }
 async function logout(){
  const current=revision;
  if(browserApp){
   await raw('/auth/session/logout','POST');
   if(revision===current)setSession(null);
   return;
  }
  try{if(session)await request('/auth/logout',{method:'POST',authenticated:true});}
  finally{if(revision===current)setSession(null);}
 }
 return {request,setSession,restoreSession,getSession:()=>session,subscribe(cb){listeners.add(cb);return ()=>listeners.delete(cb);},logout};
}
