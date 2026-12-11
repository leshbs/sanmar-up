import assert from 'node:assert/strict';
import { buildApp } from '../server/dist/app.js';
import { loadConfig } from '../server/dist/config.js';
import { HttpApiClient } from './dist/services/ApiClient.js';
import { createOnlineOperations } from './dist/online/operations.js';

const app=await buildApp({config:loadConfig({NODE_ENV:'test',STORE:'memory',JWT_SECRET:'test-secret',RATE_LIMIT_MAX:'100000',CORS_ORIGIN:'http://localhost:5173'})});
await app.ready();
let cookie='', token=null, loseNext=false;
const requests=[];
const fetchImpl=async (url, init={})=>{
 const headers={...init.headers,...(cookie?{cookie}:{})};
 const response=await app.inject({method:init.method??'GET',url,headers,...(init.body?{payload:init.body}:{})});
 const set=response.headers['set-cookie']; if(set) cookie=(Array.isArray(set)?set[0]:set).split(';')[0];
 requests.push({url,method:init.method,key:headers['idempotency-key'],body:init.body});
 if(loseNext){loseNext=false;throw new Error('response lost');}
 return new Response(response.body,{status:response.statusCode,headers:{'content-type':'application/json'}});
};
const api=new HttpApiClient({baseUrl:'',fetchImpl,getAccessToken:()=>token,onTokens:t=>{token=t?.accessToken??null;}});
const ops=createOnlineOperations(api);
async function retry(op){loseNext=true;await assert.rejects(op);return op();}
try {
 await api.register({username:'client_test',email:'client@example.com',password:'password123'});
 await assert.rejects(()=>api.login({email:'client@example.com',password:'wrong'}),e=>e.status===401);
 const login=await api.login({email:'client@example.com',password:'password123'}); assert.ok(token); assert.match(cookie,/sanmar_rt=/);
 const firstToken=token; await api.refresh(); assert.ok(token); assert.notEqual(token,null);
 assert.equal((await api.getProfile()).data.username,'client_test');
 const created=await retry(ops.createSession('standard')); const id=created.data.sessionId;
 assert.equal((await api.getActiveSession()).data.session.sessionId,id);
 await assert.rejects(()=>ops.createSession('standard')(),e=>e.status===409);
 const actions=[{seq:1,tick:1,kind:'drop',payload:{}}]; const actionOp=ops.actions(id,actions); actions[0].kind='move';
 assert.equal((await retry(actionOp)).data.acceptedThroughSeq,1);
 const scoreOp=ops.score({sessionId:id,heightM:5,achievedAtTick:1,lastActionSeq:1});
 assert.equal((await retry(scoreOp)).data.status,'verified');
 const rejected=await ops.score({sessionId:id,heightM:5000,achievedAtTick:1,lastActionSeq:1})(); assert.equal(rejected.data.status,'rejected');
 const tower={rulesetId:'standard',rulesetVersion:'1.0.0',currentHeightM:5,totalBlockCount:1,clientRevision:1,activeChunk:{chunkIndex:0,startHeightM:0,endHeightM:100,blocks:[{id:'one',type:'T',xWorldPx:100,yFromChunkBottomWorldPx:40,rotationDeg:0}]}};
 assert.equal((await retry(ops.tower(id,tower))).data.revision,1);
 const snap=(await api.getPlayerTower(login.data.userId)).data.snapshot; assert.equal(snap.activeChunk.blocks[0].type,'T');
 const ranking=(await api.getLeaderboard({limit:1})).data; assert.equal(ranking.items[0].scoreHeightM,5); assert.equal(ranking.items[0].currentHeightM,5);
 const scores=(await api.listScores({limit:1})).data; assert.ok(scores.nextCursor); assert.equal((await api.listScores({limit:1,cursor:scores.nextCursor})).data.items.length,1);
 assert.equal((await retry(ops.finish(id,1))).data.status,'finished');
 assert.equal((await api.getActiveSession()).data.session,null);
 await api.logout(); assert.equal(token,null); await assert.rejects(()=>api.refresh(),e=>e.status===401);
 const retried=requests.filter(r=>r.key); for(let i=0;i<retried.length-1;i++){const a=retried[i],b=retried[i+1];if(a.key===b.key){assert.equal(a.url,b.url);assert.equal(a.body,b.body);}}
 assert.ok(requests.filter(r=>r.key).length>=10);
 console.log('Online client: auth, refresh/logout, conflict, retries, score, pagination, leaderboard and snapshot passed');
} finally {await app.close();}
