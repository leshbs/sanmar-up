import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
import { MockCompetitiveSource } from './dist/competitive/MockCompetitive.js';
import { renderCompetitiveDemo } from './dist/competitive/CompetitiveScreen.js';

const demo=await new MockCompetitiveSource().load();
const html=renderCompetitiveDemo(demo);
for(const label of ['Inventori','Power-up','Event','Reward','Notifikasi','Belum tersedia','Belum dapat diklaim'])assert.ok(html.includes(label),label);
assert.match(html,/disabled/);assert.ok(renderCompetitiveDemo({inventory:[],powerUps:[],events:[],rewards:[],notices:[]}).includes('Tidak ada contoh.'));
demo.powerUps[0].name='<script>bad</script>';assert.ok(!renderCompetitiveDemo(demo).includes('<script>'));

const sw=await readFile(new URL('./dist/browser/sw.js',import.meta.url),'utf8');
const hooks={},cachesByName=new Map([['sanmar-shell-old',new Map()],['other-app',new Map()]]);let skipped=false,claimed=false,networkDown=false;
const cacheAPI={async open(name){if(!cachesByName.has(name))cachesByName.set(name,new Map());const data=cachesByName.get(name);return {async addAll(paths){for(const p of paths)data.set(p,`cached:${p}`);},async match(p){return data.get(p);}};},async keys(){return [...cachesByName.keys()];},async delete(name){return cachesByName.delete(name);}};
const self={location:{origin:'http://localhost'},clients:{async claim(){claimed=true;}},skipWaiting(){skipped=true;},addEventListener(type,callback){hooks[type]=callback;}};
vm.runInNewContext(sw,{self,caches:cacheAPI,URL,fetch:async()=>{if(networkDown)throw Error('offline');return 'network';}});
async function lifetime(type){let promise;hooks[type]({waitUntil(p){promise=p;}});await promise;}
await lifetime('install');assert.equal(skipped,false);const name=[...cachesByName.keys()].find(n=>n.startsWith('sanmar-shell-')&&n!=='sanmar-shell-old');assert.ok(name);assert.ok(cachesByName.get(name).has('/index.html'));assert.ok(cachesByName.get(name).has('/manifest.webmanifest'));
await lifetime('activate');assert.equal(claimed,true);assert.ok(!cachesByName.has('sanmar-shell-old'));assert.ok(cachesByName.has('other-app'));
function dispatch(path,mode='cors',method='GET'){let response;hooks.fetch({request:{url:`http://localhost${path}`,method,mode},respondWith(r){response=r;}});return response;}
assert.equal(dispatch('/api/scores'),undefined);assert.equal(dispatch('/api/scores','cors','POST'),undefined);
assert.equal(await dispatch('/','navigate'),'network');networkDown=true;assert.equal(await dispatch('/','navigate'),'cached:/index.html');assert.equal(await dispatch('/manifest.webmanifest'),'cached:/manifest.webmanifest');assert.equal(dispatch('/private'),undefined);
hooks.message({data:{type:'ACTIVATE_UPDATE'}});assert.equal(skipped,true);
console.log('Competitive demo and PWA shell: mock, escaping, offline fallback, update and API exclusion passed');
