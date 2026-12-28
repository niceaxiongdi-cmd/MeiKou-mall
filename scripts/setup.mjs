import { copyFile, constants, readFile, writeFile } from 'node:fs/promises';
const root = new URL('../', import.meta.url);
async function create(destination, action) {
  try { await action(new URL(destination, root)); console.log('Created: ' + destination); }
  catch (error) { if (error.code !== 'EEXIST') throw error; console.log('Preserved: ' + destination); }
}
await create('.env', target => copyFile(new URL('.env.example', root), target, constants.COPYFILE_EXCL));
const env = await readFile(new URL('.env', root), 'utf8');
const publicEnv = env.split(/\r?\n/).filter(line => line.startsWith('NEXT_PUBLIC_API_URL=')).join('\n') + '\n';
for (const destination of ['apps/storefront/.env.local', 'apps/admin/.env.local']) {
  await create(destination, target => writeFile(target, publicEnv, { flag: 'wx' }));
}
