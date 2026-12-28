import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile,stat} from 'node:fs/promises';
const root=new URL('../',import.meta.url);
const read=p=>readFile(new URL(p,root),'utf8');
test('stage modules, DTO validation and authentication are registered',async()=>{
 const module=await read('apps/api/src/app.module.ts');
 for(const name of ['AuthModule','MerchantsController','CatalogController','TradeController','MediaController','ExpiryService'])assert.match(module,new RegExp(name));
 assert.match(await read('apps/api/src/main.ts'),/forbidNonWhitelisted:true/);
 assert.match(await read('apps/api/src/auth/auth.service.ts'),/KEEPTTL/);
 assert.match(await read('apps/api/src/merchants/permissions.service.ts'),/merchantId_userId/);
});
test('transaction source and migration retain multi-merchant and stock constraints',async()=>{
 const schema=await read('packages/database/prisma/schema.prisma'),migration=await read('packages/database/prisma/migrations/20261228010000_auth_trade/migration.sql');
 assert.match(schema,/@@unique\(\[userId,requestKey\]\)/);
 assert.match(migration,/FOREIGN KEY \("merchantId","skuId"\)/);
 assert.match(migration,/FOREIGN KEY \("merchantId","orderId"\)/);
 const trade=await read('apps/api/src/trade/trade.controller.ts');
 assert.match(trade,/"onHand"-"reserved">=/);
 assert.match(trade,/Prisma.TransactionIsolationLevel.Serializable/);
 assert.match(trade,/userId_requestKey/);
 assert.match(await read('apps/api/src/trade/expiry.service.ts'),/reserved:\{decrement:item.quantity\}/);
});
test('UI concept assets exist and demo operations are explicitly separated',async()=>{
 for(const p of ['headphones.jpg','headphones-light.png','mug.png'])assert.ok((await stat(new URL('apps/storefront/public/demo/'+p,root))).size>1000);
 const ui=await read('apps/storefront/app/storefront.tsx');
 assert.match(ui,/if\(preview\)\{setMessage\('设计预览不创建真实订单'\)/);
 assert.match(await read('apps/admin/app/page.tsx'),/disabled=\{busy\|\|preview\}/);
});
