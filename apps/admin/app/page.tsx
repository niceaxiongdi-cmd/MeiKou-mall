'use client';
import {useState,useEffect} from 'react';
import * as Tabs from '@radix-ui/react-tabs';
import {api,client} from './api-client';
import CatalogEditor from './catalog-editor';
import {MerchantOrders} from './merchant-orders';
import type {Tokens} from '@ai-mall/api-client';
type Status='PENDING'|'ACTIVE'|'REJECTED'|'SUSPENDED';
type Merchant={id:string;name:string;slug:string;description?:string|null;status:Status;reviewNote?:string|null;createdAt:string};
type Membership={role:string;merchant:Merchant};
type User={id:string;phone:string;role:string;memberships:Membership[]};
const mock:Merchant[]=[
 {id:'m1',name:'山禾器物',slug:'shanhe',description:'生活器物与独立家居设计',status:'PENDING',createdAt:'2026-12-26T10:24:00Z'},
 {id:'m2',name:'Nebula 声学',slug:'nebula',description:'数码声学产品',status:'PENDING',createdAt:'2026-12-26T09:58:00Z'},
 {id:'m3',name:'青和瓷作',slug:'qinghe',description:'手工陶瓷与日常器物',status:'ACTIVE',createdAt:'2026-12-25T17:40:00Z'},
 {id:'m4',name:'Form Studio',slug:'form',description:'独立科技品牌',status:'REJECTED',reviewNote:'请完善资料',createdAt:'2026-12-24T08:30:00Z'}
];
const label:Record<Status,string>={PENDING:'待审核',ACTIVE:'营业中',REJECTED:'已驳回',SUSPENDED:'已停用'};
type View='review'|'apply'|'products'|'orders';
export default function Admin(){
 const [view,setView]=useState<View>('review'),[token,setToken]=useState(''),[user,setUser]=useState<User|null>(null),[preview,setPreview]=useState(true);
 const [phone,setPhone]=useState(''),[password,setPassword]=useState(''),[message,setMessage]=useState(''),[busy,setBusy]=useState(false);
 const [authError,setAuthError]=useState('');
 const [restoring,setRestoring]=useState(true);
 const [merchants,setMerchants]=useState<Merchant[]>(mock),[selected,setSelected]=useState<Merchant|null>(mock[0]??null),[filter,setFilter]=useState<Status|'ALL'>('PENDING'),[note,setNote]=useState('');
 const [storeName,setStoreName]=useState(''),[slug,setSlug]=useState(''),[description,setDescription]=useState('');
 const [merchantId,setMerchantId]=useState('');
 async function run(task:()=>Promise<void>, showError=setMessage){if(busy)return;setBusy(true);setMessage('');try{await task();}catch(e){showError(e instanceof Error?e.message:'操作失败');}finally{setBusy(false);}}
 async function openWorkspace(t:Tokens){
  const me=await api<User>('/auth/me',t.accessToken);
  const list=me.role==='PLATFORM_ADMIN'?await api<Merchant[]>('/merchants/review',t.accessToken):[];
  setToken(t.accessToken);setPassword('');setUser(me);setPreview(false);setMerchants(list);setSelected(list[0]??null);setView(me.role==='PLATFORM_ADMIN'?'review':'apply');
 }
 async function login(e:React.FormEvent){e.preventDefault();setAuthError('');await run(async()=>{
  const t=await api<Tokens>('/auth/login','','POST',{phone,password});
  client.setSession(t);
  await openWorkspace(t);
  setMessage('已连接真实管理 API');
 },setAuthError);}
 async function logout(){await run(async()=>{await client.logout();setToken('');setUser(null);setPreview(true);setMerchants(mock);setSelected(mock[0]??null);setView('review');setMerchantId('');});}
 async function review(status:Status){
  if(!selected)return;
  if(preview){setMessage('设计预览：未提交真实审批，请登录管理员账号。');return;}
  await run(async()=>{await api('/merchants/'+selected.id+'/review',token,'PATCH',{status,note:note||undefined});const rows=await api<Merchant[]>('/merchants/review',token);setMerchants(rows);setSelected(rows.find(m=>m.id===selected.id)??null);setNote('');setMessage('审核状态已更新');});
 }
 async function apply(e:React.FormEvent){e.preventDefault();await run(async()=>{await api('/merchants',token,'POST',{name:storeName,slug,description});setUser(await api<User>('/auth/me',token));setStoreName('');setSlug('');setDescription('');setMessage('申请已提交，请等待平台审核');});}
 async function resubmit(m:Merchant){await run(async()=>{await api('/merchants/'+m.id+'/resubmit',token,'PATCH',{name:storeName||m.name,slug:slug||m.slug,description:description||m.description||''});setUser(await api<User>('/auth/me',token));setMessage('已重新提交，请等待审核');});}
 const activeMemberships=(user?.memberships??[]).filter(x=>x.merchant.status==='ACTIVE');
 const activeMembership=activeMemberships.find(x=>x.merchant.id===merchantId);
 const canWrite=activeMembership?.role==='OWNER'||activeMembership?.role==='MANAGER';
 const titleMap:Record<View,string>={review:'商户入驻审核',apply:'商户入驻及店铺',products:'商品管理',orders:'订单管理'};
 useEffect(()=>client.subscribe(()=>{const next=client.getSession();if(!next){setToken('');setUser(null);setPreview(true);setMerchants(mock);setSelected(mock[0]??null);setView('review');setMerchantId('');}}),[]);
 useEffect(()=>{
  let active=true;
  client.restoreSession().then(session=>{if(active&&session)return openWorkspace(session);})
   .catch(()=>{if(active)setAuthError('暂时无法恢复登录，请重新登录。');})
   .finally(()=>{if(active)setRestoring(false);});
  return()=>{active=false;};
 },[]);
 const total=merchants.length,pending=merchants.filter(m=>m.status==='PENDING').length,active=merchants.filter(m=>m.status==='ACTIVE').length;
 if(restoring)return <main className="main"><p role="status">正在恢复登录…</p></main>;
 return <div className="layout"><aside className="sidebar"><div className="logo"><b>∕∕</b> AI Mall</div><div className="side-label">商户管理</div>
  {(preview||user?.role==='PLATFORM_ADMIN')&&<button className={'side-btn '+(view==='review'?'active':'')} onClick={()=>setView('review')}>▤　商户审核</button>}
  <button className={'side-btn '+(view==='apply'?'active':'')} onClick={()=>setView('apply')}>◇　商户入驻</button>
  <button className={'side-btn '+(view==='products'?'active':'')} onClick={()=>setView('products')}>▧　商品管理</button>
  <button className={'side-btn '+(view==='orders'?'active':'')} onClick={()=>setView('orders')}>▣　订单管理</button><div className="footer-note">AI Mall 管理工作台<br/>开发环境</div></aside>
  <div className="body"><header className="topbar"><span className="muted">工作台 / {titleMap[view]}</span><div className="actions">{preview?<span className="preview">设计预览</span>:<><span>{user?.role==='PLATFORM_ADMIN'?'平台管理员':'商户成员'}</span><button className="secondary" onClick={()=>void logout()}>退出</button></>}</div></header>
  <main className="main"><div className="heading"><div><h1>{titleMap[view]}</h1><span className="muted">{preview?'界面示例数据，不会提交真实操作':'已登录真实管理工作台'}</span></div>{!preview&&view==='review'&&<button className="secondary" disabled={busy} onClick={()=>void run(async()=>{const data=await api<Merchant[]>('/merchants/review',token);setMerchants(data);setSelected(data.find(m=>m.id===selected?.id)??null);})}>刷新</button>}</div>
   {message&&<div className="notice" role="status">{message}</div>}
   {preview&&<form className="panel" onSubmit={login}>
    <h2>连接真实工作台</h2>
    <div className="cols">
     <label className="field">手机号<input value={phone} onChange={e=>{setPhone(e.target.value);setAuthError('');}} required autoComplete="username" pattern="1[3-9][0-9]{9}"/></label>
     <div className="field">
      <label htmlFor="admin-login-password">密码</label>
      <input id="admin-login-password" type="password" value={password} onChange={e=>{setPassword(e.target.value);setAuthError('');}} required maxLength={128} autoComplete="current-password" aria-invalid={!!authError} aria-describedby={authError?'admin-login-error':undefined}/>
      {authError&&<p id="admin-login-error" className="login-error" role="alert">{authError}</p>}
     </div>
    </div>
    <button className="primary" disabled={busy}>登录</button>
   </form>}
   {view==='review'&&<><div className="cards">{[{n:'待审核申请',v:pending,i:'◇'},{n:'营业中商户',v:active,i:'✓'},{n:'全部申请',v:total,i:'▤'}].map(s=><div className="stat" key={s.n}><div className="stat-icon">{s.i}</div><div><span className="muted">{s.n}</span><strong>{s.v}</strong></div></div>)}</div>
   <div className="grid-review"><section className="panel"><h2>入驻申请</h2><Tabs.Root value={filter} onValueChange={v=>setFilter(v as Status|'ALL')}><Tabs.List className="tabs" aria-label="商户审核状态">{(['ALL','PENDING','ACTIVE','REJECTED','SUSPENDED'] as const).map(s=><Tabs.Trigger key={s} value={s} className={'tab '+(filter===s?'active':'')}>{s==='ALL'?'全部':label[s]}</Tabs.Trigger>)}</Tabs.List><Tabs.Content value={filter}><div className="table-wrap"><table><thead><tr><th>商户名称</th><th>提交时间</th><th>状态</th><th>操作</th></tr></thead><tbody>{merchants.filter(m=>filter==='ALL'||m.status===filter).map(m=><tr key={m.id}><td><strong>{m.name}</strong><div className="muted">{m.slug}</div></td><td>{new Date(m.createdAt).toLocaleDateString('zh-CN')}</td><td><span className={'badge '+(m.status==='ACTIVE'?'active':m.status==='REJECTED'?'warn':'')}>{label[m.status]}</span></td><td><button className="link" onClick={()=>{setSelected(m);setNote('');}}>查看</button></td></tr>)}</tbody></table></div>{!merchants.filter(m=>filter==='ALL'||m.status===filter).length&&<p className="empty">暂无符合条件的申请。</p>}</Tabs.Content></Tabs.Root></section>
   <section className="panel"><h2>入驻申请详情</h2>{selected?<><dl className="detail-list"><div><dt>商户名称</dt><dd><strong>{selected.name}</strong></dd></div><div><dt>店铺标识</dt><dd>{selected.slug}</dd></div><div><dt>经营说明</dt><dd>{selected.description||'未填写'}</dd></div><div><dt>状态</dt><dd>{label[selected.status]}</dd></div>{selected.reviewNote&&<div><dt>审核备注</dt><dd>{selected.reviewNote}</dd></div>}</dl><label className="field">审核备注<textarea value={note} onChange={e=>setNote(e.target.value)} placeholder="拒绝或停用时必须填写"/></label><div className="actions">{selected.status==='PENDING'&&<><button className="secondary" disabled={busy||preview||!note.trim()} onClick={()=>void review('REJECTED')}>驳回</button><button className="primary" disabled={busy||preview} onClick={()=>void review('ACTIVE')}>通过审核</button></>}{selected.status==='ACTIVE'&&<button className="secondary" disabled={busy||preview||!note.trim()} onClick={()=>void review('SUSPENDED')}>停用</button>}{selected.status==='SUSPENDED'&&<button className="primary" disabled={busy||preview} onClick={()=>void review('ACTIVE')}>恢复营业</button>}</div></>:<div className="empty">选择一条申请</div>}</section></div></>}
   {view==='apply'&&<><form className="panel" onSubmit={apply}><h2>新商户申请</h2><div className="cols"><label className="field">商户名称<input required minLength={2} maxLength={60} value={storeName} onChange={e=>setStoreName(e.target.value)}/></label><label className="field">店铺标识（英文、数字、连字符）<input required pattern="[a-z0-9][a-z0-9-]{2,39}" value={slug} onChange={e=>setSlug(e.target.value)}/></label></div><label className="field">经营说明<textarea value={description} onChange={e=>setDescription(e.target.value)} maxLength={500}/></label><button className="primary" disabled={preview||busy}>提交申请</button></form><section className="panel"><h2>我的商户</h2>{(user?.memberships??[]).map(m=><div key={m.merchant.id} className="actions" style={{padding:12,borderBottom:'1px solid #eee'}}><strong>{m.merchant.name}</strong><span className="badge">{label[m.merchant.status]}</span><span className="muted">{m.role} {m.merchant.reviewNote}</span>{m.merchant.status==='REJECTED'&&m.role==='OWNER'&&<button className="secondary" disabled={busy} onClick={()=>void resubmit(m.merchant)}>按上方资料重新提交</button>}</div>)}{!user?.memberships.length&&<p className="muted">暂无商户记录。</p>}</section></>}
   {(view==='products'||view==='orders')&&<><section className="panel"><h2>选择营业商户</h2><label className="field">店铺<select value={merchantId} onChange={e=>setMerchantId(e.target.value)}><option value="">请选择</option>{activeMemberships.map(m=><option value={m.merchant.id} key={m.merchant.id}>{m.merchant.name}</option>)}</select></label>{!activeMemberships.length&&<p className="muted">请先登录已审核通过的商户账户。</p>}</section>{activeMembership&&!preview&& (view==='products'?<CatalogEditor key={merchantId} merchantId={merchantId} shopSlug={activeMembership.merchant.slug} token={token} canWrite={canWrite}/>:<MerchantOrders merchantId={merchantId} token={token}/>)}</>}
  </main></div></div>;
}
