import { spawn } from 'node:child_process';
import { access } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { pathToFileURL } from 'node:url';
import path from 'node:path';

const root = fileURLToPath(new URL('../', import.meta.url));
export const steps = [
  ['环境初始化','setup'],
  ['启动 PostgreSQL、Redis、MinIO','infra:up'],
  ['生成 Prisma Client','db:generate'],
  ['应用开发数据库迁移','db:deploy'],
  ['启动 API、用户商城与管理后台','dev:apps']
];

export function validateLocalDatabase(env) {
  const database=env.DATABASE_URL;
  if (!database) throw new Error('DATABASE_URL 缺失，请检查项目根目录 .env');
  let url;
  try { url=new URL(database); } catch { throw new Error('DATABASE_URL 格式无效'); }
  if (!['postgresql:','postgres:'].includes(url.protocol) || !['127.0.0.1','localhost','[::1]'].includes(url.hostname)) {
    throw new Error('npm run dev 只允许迁移本地 PostgreSQL，请确认 .env 指向本地开发数据库');
  }
  const expectedPort=env.POSTGRES_PORT||'5432';
  const expectedDatabase=env.POSTGRES_DB||'ai_mall';
  if ((url.port||'5432')!==expectedPort || decodeURIComponent(url.pathname.slice(1))!==expectedDatabase) {
    throw new Error('DATABASE_URL 的端口或数据库名称与 Docker Compose 配置不一致');
  }
}

function runNpm(script) {
  const cli=process.env.npm_execpath;
  if (!cli) throw new Error('请通过 npm run dev 启动（而不是直接执行 dev.mjs）');
  return new Promise((resolve,reject)=>{
    const child=spawn(process.execPath,[cli,'run',script],{cwd:root,stdio:'inherit',env:process.env,shell:false});
    // Ctrl+C 通常由同一控制台同时传给 npm 与子进程；额外转发以支持非交互退出。
    const stop=()=>{if(!child.killed)child.kill('SIGINT');};
    process.once('SIGINT',stop);
    process.once('SIGTERM',stop);
    const cleanup=()=>{process.removeListener('SIGINT',stop);process.removeListener('SIGTERM',stop);};
    child.once('error',err=>{cleanup();reject(err);});
    child.once('exit',(code,signal)=>{
      cleanup();
      if(code===0)resolve();
      else if(signal==='SIGINT'||signal==='SIGTERM'||code===130)reject(Object.assign(new Error('启动或开发服务已停止'),{exitCode:130}));
      else reject(new Error('npm run '+script+' 执行失败（'+(code??signal??'unknown')+'）'));
    });
  });
}

export async function main(args=process.argv.slice(2)) {
  if (args.includes('--plan')) {
    console.log('AI Mall · npm run dev 启动顺序');
    for(const [label,script] of steps) console.log('  '+label+' → npm run '+script);
    console.log('商城 http://localhost:3000 | 管理后台 http://localhost:3001 | API http://localhost:4000');
    return;
  }
  if (args.length) throw new Error('未知参数；可使用 npm run dev -- --plan 预览启动顺序');
  if (Number(process.versions.node.split('.')[0])<22) throw new Error('需要 Node.js 22 或更高版本');
  try { await access(path.join(root,'node_modules','.bin',process.platform==='win32'?'turbo.cmd':'turbo')); }
  catch { throw new Error('项目依赖尚未安装。请先安装 pnpm（npm install -g pnpm@10.15.1），然后在项目根目录运行 pnpm install'); }
  for (const [label,script] of steps) {
    console.log('\n[AI Mall] '+label);
    await runNpm(script);
    if(script==='setup'){
      process.loadEnvFile(path.join(root,'.env'));
      validateLocalDatabase(process.env);
    }
  }
}

if(process.argv[1] && import.meta.url===pathToFileURL(path.resolve(process.argv[1])).href) {
  main().catch(error=>{
    console.error('\n[AI Mall] '+error.message);
    if(error.exitCode!==130)console.error('请检查 Docker Desktop、依赖和 .env；已启动的基础容器会保留，可执行 npm run infra:down 停止。');
    process.exitCode=error.exitCode||1;
  });
}
