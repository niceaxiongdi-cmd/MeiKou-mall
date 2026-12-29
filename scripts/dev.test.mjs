import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {steps,validateLocalDatabase} from './dev.mjs';
test('npm dev delegates to setup, infra, generate, migrate and app tasks',async()=>{
 const pkg=JSON.parse(await readFile(new URL('../package.json',import.meta.url),'utf8'));
 assert.equal(pkg.scripts.dev,'node scripts/dev.mjs');
 assert.equal(pkg.scripts['dev:apps'],'turbo run dev --ui=stream');
 assert.deepEqual(steps.map(([,script])=>script),['setup','infra:up','db:generate','db:deploy','dev:apps']);
 for(const [,script] of steps)assert.ok(pkg.scripts[script]);
});
test('developer launcher permits only matched local database configuration',()=>{
 assert.doesNotThrow(()=>validateLocalDatabase({DATABASE_URL:'postgresql://user:pw@127.0.0.1:5432/ai_mall?schema=public',POSTGRES_PORT:'5432',POSTGRES_DB:'ai_mall'}));
 for(const url of ['postgresql://user:pw@production.example.com:5432/ai_mall','postgresql://localhost:5433/ai_mall','postgresql://localhost:5432/another_database','http://localhost:5432/ai_mall','bad'])assert.throws(()=>validateLocalDatabase({DATABASE_URL:url,POSTGRES_PORT:'5432',POSTGRES_DB:'ai_mall'}));
 assert.throws(()=>validateLocalDatabase({}));
});
