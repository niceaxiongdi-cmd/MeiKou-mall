import { copyFile, constants, readFile, writeFile, appendFile } from 'node:fs/promises';
import { randomBytes } from 'node:crypto';
const root=new URL('../',import.meta.url);
async function create(destination,action){
 try{await action(new URL(destination,root));console.log('Created: '+destination);}
 catch(e){if(e.code!=='EEXIST')throw e;console.log('Preserved: '+destination);}
}
await create('.env',target=>copyFile(new URL('.env.example',root),target,constants.COPYFILE_EXCL));
const envPath=new URL('.env',root);
let env=await readFile(envPath,'utf8');
if(!/^JWT_SECRET=/m.test(env)){
 await appendFile(envPath,'\nJWT_SECRET='+randomBytes(48).toString('hex')+'\n');
 console.log('Generated local JWT secret');
 env=await readFile(envPath,'utf8');
}
const publicEnv=env.split(/\r?\n/).filter(line=>line.startsWith('NEXT_PUBLIC_API_URL=')||line.startsWith('NEXT_PUBLIC_STOREFRONT_URL=')).join('\n')+'\n';
for(const destination of ['apps/storefront/.env.local','apps/admin/.env.local']){
 await create(destination,target=>writeFile(target,publicEnv,{flag:'wx'}));
}
