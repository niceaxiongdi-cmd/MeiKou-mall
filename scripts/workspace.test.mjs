import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const root = new URL('../', import.meta.url);
const read = path => readFile(new URL(path, root), 'utf8');
test('workspace package manifests contain expected names and scripts', async () => {
  for (const [path, name] of [['apps/api','api'],['apps/storefront','storefront'],['apps/admin','admin'],['packages/database','database']]) {
    const manifest = JSON.parse(await read(path + '/package.json'));
    assert.equal(manifest.name, '@ai-mall/' + name);
    assert.ok(manifest.scripts.build);
    assert.ok(manifest.scripts.typecheck);
  }
});
test('database source declares merchant-scoped product and inventory relations', async () => {
  const schema = await read('packages/database/prisma/schema.prisma');
  assert.match(schema, /fields: \[merchantId, productId\], references: \[merchantId, id\]/);
  assert.match(schema, /fields: \[merchantId, skuId\], references: \[merchantId, id\]/);
  const sql = await read('packages/database/prisma/migrations/20261228000000_initial/migration.sql');
  assert.match(sql, /FOREIGN KEY \("merchantId", "productId"\)/);
  assert.match(sql, /FOREIGN KEY \("merchantId", "skuId"\)/);
  assert.match(sql, /CHECK \("onHand" >= 0 AND "reserved" >= 0 AND "reserved" <= "onHand"\)/);
});
test('infrastructure mappings are local-only', async () => {
  const compose = await read('compose.yaml');
  assert.equal((compose.match(/127\.0\.0\.1:/g) ?? []).length, 4);
  for (const service of ['postgres','redis','minio']) assert.match(compose, new RegExp('  ' + service + ':'));
});
