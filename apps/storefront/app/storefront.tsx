'use client';
import {useEffect,useRef,useState,useSyncExternalStore} from 'react';
import {usePathname,useRouter} from 'next/navigation';
import Link from 'next/link';
import {API,client} from './api-client';
import {AddressBook,addressLabel,type AddressDetails,type ShippingAddress} from './address-book';
import {CartDrawer} from './cart-drawer';
import type {Tokens} from '@ai-mall/api-client';
type Sku={id:string;name:string;priceFen:number;available:boolean};
type Shop={id:string;name:string;slug:string;description?:string|null};
type Product={id:string;title:string;description:string|null;category:string|null;merchant:Shop;skus:Sku[];imagePath?:string|null;demoImage?:string};
type Cart={merchantId:string;skuId:string;productId:string|null;shopSlug?:string|null;quantity:number;name:string;title:string;merchant:string;priceFen:number;available:boolean};
type Order={id:string;status:string;totalFen:number;expiresAt:string;shippingAddress:AddressDetails|null;merchant:{name:string};items:{id:string;title:string;quantity:number}[]};
type ShopDetail=Shop&{products:Product[]};
type Page='home'|'detail'|'shops'|'shop'|'cart'|'checkout'|'account'|'orders'|'addresses';
type Route={page:Page;id?:string;shopSlug?:string};
const accountLinks=[['account','/account','个人中心'],['addresses','/account/addresses','收货地址'],['orders','/account/orders','我的订单']] as const;
const examples:Product[]=[
 {id:'demo1',title:'Nebula One 无线耳机',description:'沉浸声场 · 精选声学设计',category:'数码',merchant:{id:'m1',name:'Nebula 声学',slug:'nebula',description:'专注声学与聆听体验'},skus:[{id:'s1',name:'深空黑',priceFen:69900,available:true},{id:'s2',name:'银雾白',priceFen:79900,available:true}],demoImage:'/demo/headphones.jpg'},
 {id:'demo2',title:'云白陶瓷马克杯',description:'简约线条 · 日常器物',category:'生活',merchant:{id:'m2',name:'青和瓷作',slug:'qinghe',description:'器具之外，是日常的质感'},skus:[{id:'s3',name:'云白 320ml',priceFen:12900,available:true}],demoImage:'/demo/mug.png'},
 {id:'demo3',title:'Quiet Form 头戴耳机',description:'自在随行 · 轻量听觉体验',category:'数码',merchant:{id:'m3',name:'Form Studio',slug:'form',description:'简约科技日常'},skus:[{id:'s4',name:'标准版',priceFen:49900,available:true}],demoImage:'/demo/headphones-light.png'}
];
const exampleShops=examples.map(p=>p.merchant);
const yuan=(n:number)=>'¥'+(n/100).toFixed(n%100===0?0:2);
const cartKey=(r:{merchantId:string;skuId:string})=>r.merchantId+':'+r.skuId;
function imageFor(p:Product){return p.demoImage||(p.imagePath?API.replace(/\/api$/,'')+p.imagePath:null);}
function ProductPhoto({p,className='photo'}:{p:Product;className?:string}){const src=imageFor(p);return <div className={className}>{src?<img src={src} alt={p.title}/>:<span className="empty-image" aria-label="暂无图片">◇</span>}</div>;}
function ProductCard({p,open}:{p:Product;open:()=>void}){return <button className="product" onClick={open}><ProductPhoto p={p}/><div className="product-copy"><div className="store-label">{p.merchant.name}</div><h3>{p.title}</h3><p>{p.description?.slice(0,55)||p.category||'精选商品'}</p><span className="price">{p.skus.length?yuan(Math.min(...p.skus.map(s=>s.priceFen))):'暂无规格'}</span></div></button>;}
function productPath(id:string,shopSlug?:string|null){
 return shopSlug?`/shops/${encodeURIComponent(shopSlug)}/products/${encodeURIComponent(id)}`:`/product/${encodeURIComponent(id)}`;
}
function readPath(path:string):Route{
 const [section,segment,kind,productId]=path.split('/').filter(Boolean);
 if(section==='shops'&&segment&&kind==='products'&&productId)return {page:'detail',id:productId,shopSlug:segment};
 if(section==='product'&&segment)return {page:'detail',id:segment};
 if(section==='shops')return segment?{page:'shop',id:segment}:{page:'shops'};
 if(section==='cart'||section==='bag')return {page:segment==='checkout'?'checkout':'cart'};
 if(section==='account')return {page:segment==='orders'?'orders':segment==='addresses'?'addresses':'account'};
 return {page:'home'};
}
export default function StorefrontApp(){
 const path=usePathname()||'/',router=useRouter(),route=readPath(path);
 const tokens=useSyncExternalStore(client.subscribe,client.getSession,()=>null);
 const [restoring,setRestoring]=useState(true);
 const [preview,setPreview]=useState(false),[previewPage,setPreviewPage]=useState<Page>('home'),[previewId,setPreviewId]=useState('');
 const cartRoute=route.page==='cart'||route.page==='checkout';
 const [cartFrom,setCartFrom]=useState<string|null>(null);
 const background=cartRoute?readPath(cartFrom??'/'):route;
 const page=preview?previewPage:background.page,id=preview?previewId:background.id;
 const shopSlug=preview?undefined:background.shopSlug;
 const accountSection=accountLinks.find(([section])=>section===page);
 const [products,setProducts]=useState<Product[]>([]),[shops,setShops]=useState<Shop[]>([]),[shop,setShop]=useState<ShopDetail|null>(null),[selected,setSelected]=useState<Product|null>(null),[skuId,setSkuId]=useState('');
 const [query,setQuery]=useState(''),[filter,setFilter]=useState(''),[loading,setLoading]=useState(false),[loadError,setLoadError]=useState(''),[message,setMessage]=useState(''),[busy,setBusy]=useState(false);
 const [cart,setCart]=useState<Cart[]>([]),[testCart,setTestCart]=useState<Cart[]>([]),[checked,setChecked]=useState<string[]>([]),[orders,setOrders]=useState<Order[]>([]);
 const [previewCart,setPreviewCart]=useState<'closed'|'cart'|'checkout'>('closed');
 const [cartLoading,setCartLoading]=useState(false),[cartError,setCartError]=useState('');
 const showCart=preview?previewCart!=='closed':cartRoute;
 const reviewingCart=preview?previewCart==='checkout':route.page==='checkout';
 const checkoutFromCart=useRef(false);
 const hasLoadedCart=useRef(false);
 const [register,setRegister]=useState(false),[phone,setPhone]=useState(''),[password,setPassword]=useState('');
 const [authError,setAuthError]=useState('');
 const [checkoutKey,setCheckoutKey]=useState<string|null>(null);
 const [addresses,setAddresses]=useState<ShippingAddress[]>([]),[addressId,setAddressId]=useState('');
 const checkoutAddress=addresses.find(address=>address.id===addressId)??addresses[0];
 const requestLock=useRef(false);
 const accountAccess=!!tokens;
 function setRealCart(rows:Cart[],preserve=false){hasLoadedCart.current=true;setCart(rows);setChecked(prev=>rows.filter(i=>i.available&&(!preserve||prev.includes(cartKey(i)))).map(cartKey));}
 async function loadCart(preserve=false){if(client.getSession())setRealCart(await client.request<Cart[]>('/trade/cart',{authenticated:true}),preserve);}
 async function loadOrders(){if(client.getSession())setOrders(await client.request<Order[]>('/trade/orders',{authenticated:true}));}
 useEffect(()=>{
  let active=true;
  client.restoreSession().catch(()=>{if(active)setMessage('暂时无法恢复登录，请稍后重试。');})
   .finally(()=>{if(active)setRestoring(false);});
  return()=>{active=false;};
 },[]);
 useEffect(()=>{
  if(!tokens){hasLoadedCart.current=false;setCart([]);setOrders([]);setChecked([]);setCheckoutKey(null);setAddresses([]);setAddressId('');}
 },[accountAccess]);
 useEffect(()=>{
  if(!showCart||preview||!accountAccess){setCartLoading(false);setCartError('');return;}
  let active=true;
  setCartLoading(true);setCartError('');
  Promise.all([
   client.request<Cart[]>('/trade/cart',{authenticated:true}),
   client.request<ShippingAddress[]>('/trade/addresses',{authenticated:true}),
  ]).then(([items,deliveryAddresses])=>{
   if(active){setRealCart(items,hasLoadedCart.current);setAddresses(deliveryAddresses);}
  }).catch(error=>{
   if(active)setCartError(error instanceof Error?error.message:'购物车加载失败');
  }).finally(()=>{if(active)setCartLoading(false);});
  return()=>{active=false;};
 },[showCart,preview,accountAccess]);
 useEffect(()=>{
  if(preview)return;
  let live=true;
  setLoading(true);setLoadError('');
  const work=async()=>{
   try{
    if(page==='home'){const data=await client.request<Product[]>('/catalog?q='+encodeURIComponent(filter));if(live)setProducts(data);}
    if(page==='shops'){const data=await client.request<Shop[]>('/catalog/shops');if(live)setShops(data);}
    if(page==='shop'){setShop(null);const data=await client.request<ShopDetail>('/catalog/shops/'+encodeURIComponent(id||''));if(live)setShop(data);}
    if(page==='detail'){setSelected(null);setSkuId('');const data=await client.request<Product>('/catalog/'+encodeURIComponent(id||''));if(live&&(!shopSlug||data.merchant.slug===shopSlug)){setSelected(data);setSkuId(data.skus.find(s=>s.available)?.id??data.skus[0]?.id??'');}}
    if(page==='orders'&&accountAccess){const data=await client.request<Order[]>('/trade/orders',{authenticated:true});if(live)setOrders(data);}
    if(page==='addresses'&&accountAccess){const data=await client.request<ShippingAddress[]>('/trade/addresses',{authenticated:true});if(live)setAddresses(data);}
   }catch(e){if(live)setLoadError(e instanceof Error?e.message:'服务连接失败');}
   finally{if(live)setLoading(false);}
  };void work();return()=>{live=false;};
 },[page,id,shopSlug,preview,filter,accountAccess]);
 useEffect(()=>{if(preview){setLoading(false);setLoadError('');if(page==='detail'){const p=examples.find(x=>x.id===id);setSkuId(p?.skus[0]?.id??'');}}},[page,id,preview]);
 async function run(fn:()=>Promise<void>, showError=setMessage){if(requestLock.current)return false;requestLock.current=true;setBusy(true);setMessage('');try{await fn();return true;}catch(e){showError(e instanceof Error?e.message:'操作失败');return false;}finally{requestLock.current=false;setBusy(false);}}
 function nav(next:Page,identifier='',productShop?:string|null){
  setMessage('');
  if(next==='cart'){
   if(preview){setPreviewCart('cart');return;}
   if(!cartRoute){checkoutFromCart.current=false;setCartFrom(path);router.push('/cart',{scroll:false});}
   return;
  }
  if(preview){setPreviewCart('closed');setPreviewPage(next);setPreviewId(identifier);return;}
  const accountPath=accountLinks.find(([section])=>section===next)?.[1];
  const target=accountPath??(next==='detail'?productPath(identifier,productShop):next==='shop'?'/shops/'+encodeURIComponent(identifier):next==='home'?'/':'/'+next);
  router.push(target);
 }
 function reviewCart(){
  setMessage('');
  if(preview){setPreviewCart('checkout');return;}
  checkoutFromCart.current=true;
  router.push('/cart/checkout',{scroll:false});
 }
 function returnToCart(){
  setMessage('');
  if(preview){setPreviewCart('cart');return;}
  if(checkoutFromCart.current)router.back();
  else router.replace('/cart',{scroll:false});
 }
 function closeCart(){
  if(preview){setPreviewCart('closed');return;}
  if(cartFrom&&route.page==='cart')router.back();
  else router.replace(cartFrom??'/',{scroll:false});
 }
 function togglePreview(){if(preview){setPreviewCart('closed');setPreview(false);setTestCart([]);setFilter('');setQuery('');setMessage('');setCheckoutKey(null);router.push('/');}else{setPreview(true);setPreviewPage('home');setPreviewId('');setTestCart([]);setFilter('');setQuery('');setMessage('');}}
 function search(e:React.FormEvent){e.preventDefault();setFilter(query.trim());nav('home');}
 const local=preview?examples:products;
 const list=local.filter(p=>!filter||[p.title,p.category,p.merchant.name].some(v=>v?.toLowerCase().includes(filter.toLowerCase())));
 const detail=page==='detail'?(preview?examples.find(p=>p.id===id):selected&&selected.id===id&&(!shopSlug||selected.merchant.slug===shopSlug)?selected:undefined):undefined;
 const sku=detail?.skus.find(s=>s.id===skuId);
 const rows=preview?testCart:cart;
 const effectiveChecked=preview?rows.map(cartKey):checked;
 const selectedRows=rows.filter(r=>effectiveChecked.includes(cartKey(r)));
 const availableRows=rows.filter(row=>row.available);
 const allSelected=availableRows.length>0&&availableRows.every(row=>effectiveChecked.includes(cartKey(row)));
 const cartBusy=busy||cartLoading;
 const canReviewCart=!cartBusy&&!cartError&&selectedRows.length>0&&selectedRows.every(row=>row.available);
 const total=selectedRows.reduce((n,r)=>n+r.quantity*r.priceFen,0);
 const visibleCartRows=reviewingCart?selectedRows:rows;
 function toggleSelection(key:string){setCheckoutKey(null);setChecked(a=>a.includes(key)?a.filter(k=>k!==key):[...a,key]);}
 async function add(buy=false){
  if(!detail||!sku?.available)return;
  if(preview){setTestCart(prev=>{const found=prev.find(i=>i.skuId===sku.id);return found?prev.map(i=>i.skuId===sku.id?{...i,quantity:Math.min(99,i.quantity+1)}:i):[...prev,{merchantId:detail.merchant.id,skuId:sku.id,productId:detail.id,quantity:1,name:sku.name,title:detail.title,merchant:detail.merchant.name,priceFen:sku.priceFen,available:true}];});if(buy)nav('cart');setMessage('已加入演示购物车');return;}
  if(!tokens){nav('account');setMessage('登录后可将商品加入购物车');return;}
  await run(async()=>{const items=await client.request<Cart[]>('/trade/cart',{authenticated:true});const old=items.find(i=>i.skuId===sku.id);if((old?.quantity??0)>=99)throw Error('已达到单项数量上限');await client.request('/trade/cart',{authenticated:true,method:'PUT',body:{merchantId:detail.merchant.id,skuId:sku.id,quantity:(old?.quantity??0)+1}});await loadCart();setCheckoutKey(null);if(buy)nav('cart');setMessage('已加入购物车');});
 }
 async function updateCartItem(row:Cart,quantity:number){
  if(preview){
   setTestCart(previous=>quantity===0?previous.filter(item=>cartKey(item)!==cartKey(row)):previous.map(item=>cartKey(item)===cartKey(row)?{...item,quantity}:item));
   return;
  }
  if(tokens)await run(async()=>{
   await client.request('/trade/cart',{authenticated:true,method:'PUT',body:{merchantId:row.merchantId,skuId:row.skuId,quantity}});
   setCheckoutKey(null);
   await loadCart(true);
  });
 }
 async function checkout(){
  if(preview){setMessage('设计预览不创建真实订单');return;}
  if(!tokens||!canReviewCart||!checkoutAddress)return;
  const key=checkoutKey??crypto.randomUUID();setCheckoutKey(key);
  await run(async()=>{
   await client.request('/trade/checkout',{authenticated:true,method:'POST',body:{requestKey:key,addressId:checkoutAddress.id,items:selectedRows.map(r=>({merchantId:r.merchantId,skuId:r.skuId,quantity:r.quantity,priceFen:r.priceFen}))}});
   setCheckoutKey(null);
   setRealCart(cart.filter(row=>!checked.includes(cartKey(row))),true);
   nav('orders');setMessage('开发订单已创建，尚未接入真实支付；15 分钟后自动关单。');
   if(page==='orders')await loadOrders();
  });
 }
 function saveAddress(address:AddressDetails,id?:string){
  return run(async()=>{
   const saved=await client.request<ShippingAddress>('/trade/addresses'+(id?'/'+id:''),{authenticated:true,method:id?'PUT':'POST',body:address});
   setAddresses(previous=>id?previous.map(item=>item.id===id?saved:item):[saved,...previous]);
   setCheckoutKey(null);
  });
 }
 function removeAddress(id:string){
  return run(async()=>{
   await client.request('/trade/addresses/'+id,{authenticated:true,method:'DELETE'});
   setAddresses(previous=>previous.filter(item=>item.id!==id));
   setCheckoutKey(null);
  });
 }
 async function login(e:React.FormEvent){
  e.preventDefault();
  if(preview)return;
  setAuthError('');
  await run(async()=>{
   const data=await client.request<Tokens>('/auth/'+(register?'register':'login'),{method:'POST',body:{phone,password}});
   client.setSession(data);setPassword('');setMessage('登录成功');
  },setAuthError);
 }
 async function logout(){await run(async()=>{await client.logout();setMessage('已退出登录');});}
 async function share(){if(preview){setMessage('示例商品不能生成真实分享链接。');return;}try{const url=detail?new URL(productPath(detail.id,detail.merchant.slug),window.location.origin).href:window.location.href;await navigator.clipboard.writeText(url);setMessage('分享链接已复制');}catch{setMessage('请复制浏览器地址栏中的链接');}}
 const realShop=preview?(exampleShops.find(s=>s.slug===id)?{...exampleShops.find(s=>s.slug===id)!,products:examples.filter(p=>p.merchant.slug===id)}:null):shop;
 return <>
 <header className="shell"><div className="wrap nav"><button className="logo iconbutton" onClick={()=>nav('home')}><span className="mark">∕∕</span>AI Mall</button><button className={'navlink desktop-nav '+(page==='home'?'active':'')} onClick={()=>nav('home')}>发现</button><button className={'navlink desktop-nav '+(['shops','shop','detail'].includes(page)?'active':'')} onClick={()=>nav('shops')}>精选店铺</button><form className="search" onSubmit={search}><span>✦</span><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="搜索商品或店铺" aria-label="商品搜索"/><button className="iconbutton">搜索</button></form><button className="iconbutton" aria-haspopup="dialog" aria-controls="cart-drawer" aria-expanded={showCart} onClick={()=>nav('cart')}>购物车 {rows.reduce((a,r)=>a+r.quantity,0)||''}</button><button className="iconbutton" onClick={()=>nav('account')}>{tokens||restoring?'我的':'登录'}</button></div></header>
 <main className="wrap">
 <div className="section-heading mode-bar"><p>{preview?'设计预览 · 示例不参与交易':'独立品牌与精选店铺'}</p><button className="secondary" onClick={togglePreview}>{preview?'返回真实商城':'设计预览'}</button></div>
 {!showCart&&message&&<div className="notice" role="status">{message}</div>}{loadError&&!preview&&<div className="notice" role="alert">{loadError}</div>}
 {page==='home'&&<><section className="hero"><div className="hero-copy"><span className="overline">AI MALL · 精选生活</span><h1>发现，<br/>恰好适合你的好物</h1><p>从独立店铺探索具有设计感的商品，让每一次选购更接近真实需求。</p><button className="primary" onClick={()=>document.getElementById('discover')?.scrollIntoView({behavior:'smooth'})}>探索精选　→</button></div><div className="hero-art"><img src="/demo/headphones.jpg" alt="无线耳机摄影"/></div></section>
 <div className="section-heading"><div><h2>精选策展</h2><p>按主题探索好物</p></div></div><div className="collections">{[{name:'专注声场',q:'数码',src:'/demo/headphones.jpg'},{name:'日常器物',q:'生活',src:'/demo/mug.png'},{name:'轻盈科技',q:'数码',src:'/demo/headphones-light.png'}].map(c=><button className="collection" key={c.name} onClick={()=>{setFilter(c.q);setQuery(c.q);document.getElementById('discover')?.scrollIntoView({behavior:'smooth'});}}><img src={c.src} alt=""/><strong>{c.name}</strong><span>{c.q} →</span></button>)}</div>
 <div className="section-heading" id="discover"><div><h2>{filter?'搜索结果':'发现好物'}</h2><p>{filter||'来自独立店铺的精选商品'}</p></div>{filter?<button className="secondary" onClick={()=>{setQuery('');setFilter('');}}>清除搜索</button>:<button className="secondary" onClick={()=>nav('shops')}>探索店铺 →</button>}</div>
 {loading&&!preview?<div className="panel muted">正在加载商品…</div>:list.length?<div className="products">{list.map(p=><ProductCard p={p} key={p.id} open={()=>nav('detail',p.id,p.merchant.slug)}/>)}</div>:<div className="panel muted">暂无符合条件的已发布商品。</div>}</>}
 {page==='shops'&&<><div className="section-heading"><div><h2>精选独立店铺</h2><p>探索正在营业的品牌与商户</p></div></div><div className="products">{(preview?exampleShops:shops).map(s=><button key={s.id} className="shop-card" onClick={()=>nav('shop',s.slug)}><span className="shop-avatar">{s.name.slice(0,1)}</span><span><strong>{s.name}</strong><p className="muted">{s.description||'精选店铺'}</p></span><span>→</span></button>)}</div>{!(preview?exampleShops:shops).length&&<div className="panel muted">{loading?'正在加载…':'暂无已营业店铺。'}</div>}</>}
 {page==='shop'&&<>{realShop?<><section className="shop-hero"><div className="shop-avatar">{realShop.name.slice(0,1)}</div><div><button className="navlink" onClick={()=>nav('shops')}>← 精选店铺</button><h1>{realShop.name}</h1><p className="muted">{realShop.description||'欢迎探索该店铺的商品。'}</p><button className="secondary" onClick={()=>void share()}>分享店铺</button></div></section><div className="section-heading"><h2>店铺商品</h2><p>{realShop.products.length} 件</p></div>{realShop.products.length?<div className="products">{realShop.products.map(p=><ProductCard key={p.id} p={p} open={()=>nav('detail',p.id,p.merchant.slug)}/>)}</div>:<div className="panel muted">该店铺暂无已发布商品。</div>}</>:<div className="panel muted">{loading?'正在打开店铺…':'店铺不存在或暂不可访问。'}</div>}</>}
 {page==='detail'&&<>{detail?<section className="panel two-col"><ProductPhoto p={detail} className="photo detail-image"/><div className="detail-copy"><div className="detail-actions"><button className="secondary" onClick={()=>nav('shop',detail.merchant.slug)}>← 返回店铺</button><button className="secondary" onClick={()=>void share()}>分享商品</button></div><button className="store-link" onClick={()=>nav('shop',detail.merchant.slug)}>{detail.merchant.name}　→</button><h1>{detail.title}</h1><p className="muted">{detail.description}</p><p className="price">{sku?yuan(sku.priceFen):'暂无可售规格'}</p><h3>选择规格</h3><div>{detail.skus.map(s=><button key={s.id} disabled={!s.available} aria-pressed={skuId===s.id} className={'chip '+(skuId===s.id?'selected':'')} onClick={()=>setSkuId(s.id)}>{s.name}{!s.available?'（缺货）':''}</button>)}</div><div className="detail-actions purchase"><button className="secondary" disabled={busy||!sku?.available} onClick={()=>void add()}>加入购物车</button><button className="primary" disabled={busy||!sku?.available} onClick={()=>void add(true)}>立即选购</button></div></div></section>:<div className="panel muted">{loading?'正在读取商品…':'商品不存在、已下架或暂不可访问。'}</div>}</>}
 {accountSection&&<><div className="section-heading"><h2>{accountSection[2]}</h2></div>{restoring&&!preview?<p className="panel muted" role="status">正在恢复登录…</p>:!tokens||preview?<form className="panel login-panel" onSubmit={login}><h2>{register?'注册账号':'账号登录'}</h2>{preview&&<p className="muted">设计预览不提交真实登录。</p>}<label className="field">手机号<input value={phone} required autoComplete="username" pattern="1[3-9][0-9]{9}" disabled={preview} onChange={e=>{setPhone(e.target.value);setAuthError('');}}/></label>
 <div className="field">
  <label htmlFor="storefront-password">密码</label>
  <input id="storefront-password" type="password" value={password} required minLength={register?10:undefined} maxLength={128} disabled={preview} autoComplete={register?'new-password':'current-password'} onChange={e=>{setPassword(e.target.value);setAuthError('');}} aria-invalid={!!authError&&!preview} aria-describedby={authError&&!preview?'storefront-login-error':undefined}/>
  {authError&&!preview&&<p id="storefront-login-error" className="login-error" role="alert">{authError}</p>}
 </div><button className="primary" disabled={busy||preview}>{register?'注册':'登录'}</button> <button className="secondary" type="button" onClick={()=>{setRegister(!register);setAuthError('');}}>{register?'已有账号':'创建账号'}</button></form>:<><nav className="account-nav detail-actions" aria-label="个人中心导航">
 {accountLinks.map(([section,href,label])=><Link className="secondary" key={section} href={href} aria-current={page===section?'page':undefined} onClick={()=>setMessage('')}>{label}</Link>)}
 </nav>
 {page==='account'&&<section className="member-card"><h2>AI Mall 会员空间</h2><p>当前已登录</p><button className="secondary" disabled={busy} onClick={()=>void logout()}>退出登录</button></section>}
 {page==='addresses'&&<AddressBook addresses={addresses} busy={busy||loading} onSave={saveAddress} onRemove={removeAddress}/>}
 {page==='orders'&&<section className="panel"><h2>订单列表</h2>{orders.length?orders.map(o=><div className="cart-line" key={o.id}><div><h3>{o.merchant.name}</h3><p className="muted">{o.items.map(i=>i.title+' × '+i.quantity).join('、')}</p><p>{o.status==='CANCELLED'?'已取消':'待支付（开发订单）'}</p>{o.shippingAddress&&<p className="muted address-summary">{addressLabel(o.shippingAddress)}</p>}{o.status==='PENDING_PAYMENT'&&<small className="muted">截止 {new Date(o.expiresAt).toLocaleString('zh-CN')}</small>}</div><strong>{yuan(o.totalFen)}</strong>{o.status==='PENDING_PAYMENT'&&<button className="secondary" disabled={busy} onClick={()=>void run(async()=>{await client.request('/trade/orders/'+o.id+'/cancel',{authenticated:true,method:'POST'});await loadOrders();})}>取消订单</button>}</div>):<p className="muted">暂无订单。</p>}</section>}</>}<section className="panel assistant"><span className="overline">✦ AI 选购助手</span><h2>更懂你的购物体验</h2><p className="muted">语义搜索及智能推荐将在 AI 阶段接入。</p></section></>}
 <footer className="footer">AI Mall · 多商户私域商城</footer></main><nav className="mobile-nav" aria-label="商城导航">{([['home','✦','发现'],['shops','◇','店铺'],['cart','▢','购物车'],['account','○','我的']] as const).map(([p,i,label])=><button key={p} className={'navlink '+((p==='cart'?showCart:page===p)?'active':'')} aria-haspopup={p==='cart'?'dialog':undefined} aria-controls={p==='cart'?'cart-drawer':undefined} aria-expanded={p==='cart'?showCart:undefined} onClick={()=>nav(p)}><span>{i}</span>{label}</button>)}</nav>
 <CartDrawer open={showCart} onClose={closeCart} reviewing={reviewingCart} count={visibleCartRows.length} summary={<>
  {reviewingCart?<button className="secondary" disabled={cartBusy} onClick={returnToCart}>返回购物车</button>:<label className="cart-item">
   <input type="checkbox" disabled={preview||cartBusy||!availableRows.length} checked={allSelected} onChange={()=>{
    setCheckoutKey(null);
    setChecked(allSelected?[]:availableRows.map(cartKey));
   }}/>
   全选可售
  </label>}
  <strong>合计 {yuan(total)}</strong>
  <button className="primary" disabled={!canReviewCart||(reviewingCart&&!preview&&!checkoutAddress)} onClick={()=>{
   if(reviewingCart){void checkout();return;}
   reviewCart();
  }}>
   {reviewingCart?'提交订单':'去结算'}（{selectedRows.length}）
  </button>
 </>}>
  {showCart&&message&&<div className="notice" role="status">{message}</div>}
  {cartError&&<div className="notice" role="alert">{cartError}</div>}
  {restoring&&!preview?<p className="panel muted" role="status">正在恢复登录…</p>:!tokens&&!preview?<div className="panel">
   <p>请登录查看购物车。</p>
   <button className="primary" onClick={()=>nav('account')}>前往登录</button>
  </div>:visibleCartRows.length?[...new Set(visibleCartRows.map(row=>row.merchantId))].map(merchantId=><section className="panel" key={merchantId}>
   <h3>{visibleCartRows.find(row=>row.merchantId===merchantId)?.merchant}</h3>
   {visibleCartRows.filter(row=>row.merchantId===merchantId).map(row=><div className="cart-line cart-select" key={cartKey(row)}>
    <div className="cart-item">
     {!reviewingCart&&<input type="checkbox" aria-label={`选择 ${row.title} ${row.name}`} checked={effectiveChecked.includes(cartKey(row))} disabled={preview||!row.available||cartBusy} onChange={()=>toggleSelection(cartKey(row))}/>}
     <span>
      {row.productId&&!reviewingCart?<button className="cart-product-name" disabled={cartBusy} onClick={()=>row.productId&&nav('detail',row.productId,row.shopSlug)}>{row.title}</button>:<strong>{row.title}</strong>}
      <small>{row.name}{reviewingCart?` × ${row.quantity}`:!row.available?' · 不可售':''}</small>
     </span>
    </div>
    <span>{yuan(row.priceFen*row.quantity)}</span>
    {!reviewingCart&&<div className="cart-item-actions">
     <button className="cart-remove" disabled={cartBusy} onClick={()=>void updateCartItem(row,0)} aria-label={`移除 ${row.title} ${row.name}`}>移除</button>
     <div className="quantity">
      <button disabled={cartBusy||row.quantity<=1} onClick={()=>void updateCartItem(row,row.quantity-1)} aria-label="减少数量">−</button>
      {row.quantity}
      <button disabled={cartBusy||row.quantity>=99||!row.available} onClick={()=>void updateCartItem(row,row.quantity+1)} aria-label="增加数量">+</button>
     </div>
    </div>}
   </div>)}
  </section>):!cartError&&<div className="panel">
   <p className="muted">{cartLoading?'正在加载…':reviewingCart?'没有可结算的商品。':'购物车暂无商品。'}</p>
   {!cartLoading&&!reviewingCart&&<button className="secondary" onClick={closeCart}>继续购物</button>}
  </div>}
  {reviewingCart&&tokens&&!preview&&<section className="panel">
   <h3>收货地址</h3>
   {addresses.length?<label className="field">配送至<select
    value={checkoutAddress?.id??''}
    disabled={cartBusy}
    onChange={event=>{setAddressId(event.target.value);setCheckoutKey(null);}}>
    {addresses.map(address=><option key={address.id} value={address.id}>{addressLabel(address)}</option>)}
   </select></label>:!cartError&&<p className="muted">{cartLoading?'正在加载收货地址…':'请先添加收货地址。'}</p>}
   <button className="secondary" disabled={busy} onClick={()=>nav('addresses')}>管理收货地址</button>
  </section>}
 </CartDrawer>
 </>;
}
