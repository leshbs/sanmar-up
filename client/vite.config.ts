import { defineConfig } from 'vite';
import { createHash } from 'node:crypto';
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

// Build-time shell manifest: no API response or user data enters the cache.
function offlineShell() {
 return { name:'sanmar-offline-shell', apply:'build', async closeBundle() {
  const root=join(process.cwd(),'dist','browser');
  async function files(dir) { const entries=await readdir(join(root,dir),{withFileTypes:true});return (await Promise.all(entries.map(e=>e.isDirectory()?files(join(dir,e.name)):[join(dir,e.name).replaceAll('\\','/')]))).flat(); }
  const paths=(await files('')).filter(path=>path!=='sw.js').sort();
  const digest=createHash('sha256');for(const path of paths){digest.update(path);digest.update(await readFile(join(root,path)));}
  const cacheName=`sanmar-shell-${digest.digest('hex').slice(0,16)}`;
  const source=`const CACHE=${JSON.stringify(cacheName)};\nconst ASSETS=${JSON.stringify(paths.map(p=>'/'+p))};\n`+await readFile(join(process.cwd(),'src','service-worker.js'),'utf8');
  await writeFile(join(root,'sw.js'),source);
 } };
}
export default defineConfig({ server:{proxy:{'/api':{target:'http://127.0.0.1:3000',ws:true}}},preview:{proxy:{'/api':{target:'http://127.0.0.1:3000',ws:true}}},build:{outDir:'dist/browser'},plugins:[offlineShell()] });
