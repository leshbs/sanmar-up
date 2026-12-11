import assert from 'node:assert/strict';
import { buildApp } from '../server/dist/app.js';
import { loadConfig } from '../server/dist/config.js';
import WebSocket from 'ws';
import { HttpApiClient } from './dist/services/ApiClient.js';
import { createOnlineOperations } from './dist/online/operations.js';
import { SocketClient } from './dist/online/SocketClient.js';

const { WebSocketEventTransport } = await import('../server/dist/events/websocket.js');
const { MemorySocketTicketStore } = await import('../server/dist/events/tickets.js');
const { systemClock } = await import('../server/dist/clock.js');
/* The WebSocket transport wraps the raw http server, and `app.inject` bypasses
 * it, so the D5 realtime check attaches the transport explicitly. */
const socketTickets=new MemorySocketTicketStore();
const app=await buildApp({config:loadConfig({NODE_ENV:'test',STORE:'memory',JWT_SECRET:'test-secret',RATE_LIMIT_MAX:'100000',CORS_ORIGIN:'http://localhost:5173'}),socketTickets});
await app.ready();
const startRealtime=async () => {
 await app.listen({host:'127.0.0.1',port:0});
 const transport=new WebSocketEventTransport(app.server,{tickets:socketTickets,clock:systemClock});
 const address=app.server.address();
 return {port:typeof address==='object'&&address?address.port:0,close:async()=>{await transport.close();}};
};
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

 /* ---------------- D5: quiz, challenge, power-up, reward, realtime ---------------- */
 const realtimeServer=await startRealtime();
 await api.login({email:'client@example.com',password:'password123'});
 const address=app.server.address(); const port=typeof address==='object'&&address?address.port:0;
 try {
  const d5api=new HttpApiClient({baseUrl:'',fetchImpl,getAccessToken:()=>token,onTokens:t=>{token=t?.accessToken??null;}});
  const online=createOnlineOperations(d5api);
  /* The correct option never leaves the server, so the bank itself is the honest oracle here. */
  /* Imported after `app` registers the bank, so the server-side copy is the oracle. */
  const { QUIZ_BANK }=await import('../server/dist/modules/quiz/bank.js');
  const correctOption=(questionId)=>QUIZ_BANK.find(q=>q.id===questionId)?.correctOptionIndex;
  const attempt=await online.startQuizAttempt('general')();
  assert.equal(attempt.data.status,'open'); assert.equal(attempt.data.question.options.length,4); assert.equal(attempt.data.correct,null);
  assert.equal((await d5api.getQuizAttempt(attempt.data.attemptId)).data.question.questionId,attempt.data.question.questionId);
  const option=correctOption(attempt.data.question.questionId);
  assert.ok(Number.isInteger(option),'served question is in the server bank: '+attempt.data.question.questionId);
  const first=await online.answerQuizAttempt(attempt.data.attemptId,option)();
  assert.equal(first.data.correct,true); assert.ok(first.data.challengeToken);
  await assert.rejects(()=>online.answerQuizAttempt(attempt.data.attemptId,1)(),e=>e.status>=400);

  /* The target account exists before the challenge; the challenger needs a correct answer. */
  const targetApi=new HttpApiClient({baseUrl:'',fetchImpl,getAccessToken:()=>null,onTokens:()=>{}});
  const targetUser=await targetApi.register({username:'client_target',email:'target@example.com',password:'password123'});
  let challengeToken=first.data.challengeToken;
  if(!challengeToken) throw new Error('quiz bank never produced a correct answer to open a challenge');
  const challenge=await online.createChallenge({token:challengeToken,targetUserId:targetUser.data.userId})();
  assert.equal(challenge.data.status,'pending'); assert.equal(challenge.data.effect.expiresAt,null);
  assert.equal((await d5api.getChallenge(challenge.data.challengeId)).data.target.userId,targetUser.data.userId);
  assert.equal((await d5api.getChallengeInbox({status:'pending'})).data.items.length,0,'sender inbox stays empty');
  /* Only the target acknowledges, and only then does the effect get a window. */
  const login2=await targetApi.login({email:'target@example.com',password:'password123'});
  const targetClient=new HttpApiClient({baseUrl:'',fetchImpl,getAccessToken:()=>login2.data.accessToken,onTokens:()=>{}});
  const targetInbox=await targetClient.getChallengeInbox({status:'pending'});
  assert.equal(targetInbox.data.items.length,1);
  const ack=await targetClient.acknowledgeChallenge(challenge.data.challengeId,'applied');
  assert.equal(ack.data.status,'applied'); assert.ok(ack.data.effect.startsAt); assert.ok(ack.data.effect.expiresAt);
  assert.equal((await targetClient.acknowledgeChallenge(challenge.data.challengeId,'applied')).data.status,'applied','idempotent ack');

  const powerUps=await d5api.listPowerUps();
  assert.equal(powerUps.data.items.length,9);
  assert.equal((await d5api.getPowerUp(powerUps.data.items[0].powerUpId)).data.kind,powerUps.data.items[0].kind);
  assert.equal((await d5api.getPowerUpInventory()).data.active,null);
  const activation=await online.activatePowerUp(powerUps.data.items[0].powerUpId)();
  assert.ok(activation.data.activationId);
  assert.equal((await d5api.getPowerUpInventory()).data.active.powerUpId,powerUps.data.items[0].powerUpId,'one active power-up per player');
  await assert.rejects(()=>online.activatePowerUp(powerUps.data.items[1].powerUpId)(),e=>e.status===409);
  await assert.rejects(()=>d5api.getPowerUp('puw_ghost'),e=>e.status===404);
  const events=await d5api.listEvents(); assert.ok(Array.isArray(events.data.items));
  assert.ok(Array.isArray((await d5api.listRewards()).data.items));
  await assert.rejects(()=>d5api.claimReward('rwd_ghost_ghost'),e=>e.status===404);

  /* Realtime: the ticket authenticates the socket, and the handshake ends in ready. */
  const received=[];
  const port=realtimeServer.port;
  const socketClient=new SocketClient({url:`ws://127.0.0.1:${port}/api/realtime`,api:d5api,onEvent:event=>received.push(event),createSocket:url=>new WebSocket(url)});
  await socketClient.start();
  for(let i=0;i<100&&socketClient.getStatus()!=='ready';i++) await new Promise(r=>setTimeout(r,20));
  assert.equal(socketClient.getStatus(),'ready');
  socketClient.stop();
  assert.equal(socketClient.getStatus(),'stopped');
 } finally {await realtimeServer.close();}
 console.log('Online client: auth, refresh/logout, conflict, retries, score, pagination, leaderboard and snapshot passed');
 console.log('Competitive client: quiz, challenge create/ack, power-up activation, events, rewards and realtime handshake passed');
} finally {await app.close();}
