import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile,stat } from 'node:fs/promises';
import {createClient,ApiError,parseFen} from '../packages/api-client/src/index.mjs';
const root=new URL('../',import.meta.url),read=p=>readFile(new URL(p,root),'utf8');
const reply=(status,json)=>new Response(JSON.stringify(json),{status,headers:{'Content-Type':'application/json'}});
test('money uses exact integer cents and rejects excess precision',()=>{
 assert.equal(parseFen('0.29'),29);assert.equal(parseFen('19.9'),1990);assert.equal(parseFen('100000'),10000000);
 for(const bad of ['','1.001','-1','1e3','NaN','100000.01','abc'])assert.throws(()=>parseFen(bad));
});
test('concurrent 401 responses rotate token once and retry with current access token',async()=>{
 let rotations=0;
 const client=createClient('http://local/api',async(url,req)=>{
  if(url.endsWith('/auth/refresh')){rotations++;assert.equal(JSON.parse(req.body).refreshToken,'r1');await new Promise(r=>setTimeout(r,10));return reply(200,{accessToken:'a2',refreshToken:'r2'});}
  return req.headers.Authorization==='Bearer a2'?reply(200,{ok:true}):reply(401,{message:'expired'});
 });
 client.setSession({accessToken:'a1',refreshToken:'r1'});
 const responses=await Promise.all([client.request('/one',{authenticated:true}),client.request('/two',{authenticated:true})]);
 assert.equal(rotations,1);assert.equal(responses.every(r=>r.ok),true);assert.equal(client.getSession().refreshToken,'r2');
});
test('expired refresh clears session; anonymous calls do not refresh',async()=>{
 let rotations=0;const client=createClient('http://local/api',async(url)=>{if(url.endsWith('/auth/refresh'))rotations++;return reply(401,{message:'expired'});});
 client.setSession({accessToken:'a1',refreshToken:'r1'});
 await assert.rejects(client.request('/public'),ApiError);assert.equal(rotations,0);
 await assert.rejects(client.request('/private',{authenticated:true}),ApiError);assert.equal(rotations,1);assert.equal(client.getSession(),null);
});
test('logout or session change cannot be overwritten by late refresh',async()=>{
 let complete;const client=createClient('http://local/api',async(url)=>url.endsWith('/auth/refresh')?new Promise(r=>{complete=r;}):reply(401,{message:'expired'}));
 client.setSession({accessToken:'a1',refreshToken:'r1'});
 const pending=client.request('/private',{authenticated:true});
 while(!complete)await new Promise(r=>setTimeout(r,1));
 client.setSession(null);complete(reply(200,{accessToken:'a2',refreshToken:'r2'}));
 await assert.rejects(pending,ApiError);assert.equal(client.getSession(),null);
});
test('browser session restores once with credentials and logout clears it',async()=>{
 const calls=[];
 const client=createClient('http://local/api',async (url,options)=>{
  calls.push({url,options});
  return url.endsWith('/logout')?reply(200,{ok:true}):reply(201,{accessToken:'restored'});
 },'storefront');
 const sessions=await Promise.all([client.restoreSession(),client.restoreSession()]);
 assert.deepEqual(sessions,[{accessToken:'restored'},{accessToken:'restored'}]);
 assert.equal(calls.length,1);
 assert.equal(calls[0].url,'http://local/api/auth/session');
 assert.equal(calls[0].options.credentials,'include');
 assert.equal(calls[0].options.headers['X-AI-Mall-App'],'storefront');
 assert.equal(calls[0].options.body,undefined);
 await client.logout();
 assert.equal(calls[1].url,'http://local/api/auth/session/logout');
 assert.equal(calls[1].options.credentials,'include');
 assert.equal(client.getSession(),null);
});
test('share routes, merchant scoping and SKU lifecycle are wired in source',async()=>{
 for(const f of ['product/[id]/page.tsx','shops/page.tsx','shops/[slug]/page.tsx','shops/[slug]/products/[id]/page.tsx','bag/page.tsx','cart/page.tsx','cart/checkout/page.tsx','account/page.tsx','account/addresses/page.tsx','account/orders/page.tsx'])assert.ok((await stat(new URL('apps/storefront/app/'+f,root))).size>0);
 const catalog=await read('apps/api/src/catalog/catalog.controller.ts');
 assert.match(catalog,/merchantId,productId:id/);assert.match(catalog,/where:\{active:true\}/);assert.match(catalog,/at least|至少保留一个启用规格/);
 const trade=await read('apps/api/src/trade/trade.controller.ts');
 assert.match(trade,/!item.sku.active/);assert.match(trade,/expected.priceFen!==item.sku.priceFen/);assert.match(trade,/OR:cart.map/);
 const migration=await read('packages/database/prisma/migrations/20261228030000_catalog_editor/migration.sql');
 assert.match(migration,/ADD COLUMN "active" BOOLEAN NOT NULL DEFAULT true/);
});
