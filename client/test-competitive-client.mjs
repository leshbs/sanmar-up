import assert from 'node:assert/strict';
import { buildApp } from '../server/dist/app.js';
import { loadConfig } from '../server/dist/config.js';
import { QUIZ_BANK } from '../server/dist/modules/quiz/bank.js';
import { HttpApiClient } from './dist/services/ApiClient.js';
import { SocketClient } from './dist/services/SocketClient.js';
import { createOnlineOperations } from './dist/online/operations.js';

const app = await buildApp({ config: loadConfig({ NODE_ENV: 'test', STORE: 'memory', JWT_SECRET: 'test-secret', RATE_LIMIT_MAX: '100000' }) });
await app.ready();
let loseNext = false;
function makeClient() {
  let token = null;
  return new HttpApiClient({ baseUrl: '', getAccessToken: () => token, onTokens: t => { token = t?.accessToken ?? null; },
    fetchImpl: async (url, init) => {
      const response = await app.inject({ method: init.method, url, headers: init.headers, ...(init.body ? { payload: init.body } : {}) });
      if (loseNext) { loseNext = false; throw new Error('response lost'); }
      return new Response(response.body, { status: response.statusCode });
    } });
}
try {
  const sender = makeClient(), target = makeClient();
  for (const [api, name] of [[sender, 'd5_sender'], [target, 'd5_target']]) {
    await api.register({ username: name, email: `${name}@example.com`, password: 'password123' });
    await api.login({ email: `${name}@example.com`, password: 'password123' });
  }
  const targetId = (await target.getProfile()).data.userId;
  const attempt = (await sender.startQuizAttempt()).data;
  assert.equal((await sender.getQuizAttempt(attempt.attemptId)).data.correct, null);
  const question = QUIZ_BANK.find(q => q.id === attempt.question.questionId);
  const token = (await sender.answerQuizAttempt(attempt.attemptId, question.correctOptionIndex)).data.challengeToken;
  assert.ok(token);
  const create = createOnlineOperations(sender).challenge({ token, targetUserId: targetId });
  loseNext = true; await assert.rejects(create);
  const challenge = (await create()).data;
  assert.equal((await target.getChallengeInbox({ status: 'pending' })).data.items[0].challengeId, challenge.challengeId);
  assert.equal((await target.getChallenge(challenge.challengeId)).data.effect.startsAt, null);
  const ack = createOnlineOperations(target).acknowledgeChallenge(challenge.challengeId, 'applied');
  loseNext = true; await assert.rejects(ack);
  assert.ok((await ack()).data.effect.startsAt);
  assert.ok((await sender.createSocketTicket()).data.ticket);
  const catalog = (await sender.listPowerUps()).data.items;
  assert.ok(catalog.length);
  assert.equal((await sender.getPowerUp(catalog[0].powerUpId)).data.kind, catalog[0].kind);
  assert.ok((await sender.getPowerUpInventory()).data.items.length);
  assert.equal((await sender.activatePowerUp(catalog[0].powerUpId)).data.powerUp.powerUpId, catalog[0].powerUpId);
  assert.ok(Array.isArray((await sender.listEvents()).data.items));
  assert.ok(Array.isArray((await sender.listRewards()).data.items));

  const sockets = [], events = [];
  let ready = 0, tickets = 0;
  const socketClient = new SocketClient({ url: 'ws://example/api/realtime',
    api: { createSocketTicket: async () => ({ data: { ticket: `ticket-${++tickets}` } }) },
    createSocket: () => { const socket = { send: frame => { socket.sent = JSON.parse(frame); }, close: () => socket.onclose?.() }; sockets.push(socket); return socket; },
    onReady: () => { ready++; }, onEvent: event => events.push(event) });
  socketClient.start(); await new Promise(resolve => setTimeout(resolve, 0));
  sockets[0].onopen(); assert.deepEqual(sockets[0].sent, { type: 'auth', ticket: 'ticket-1' });
  const emit = (socket, frame) => socket.onmessage({ data: JSON.stringify(frame) });
  emit(sockets[0], { type: 'ready', userId: targetId, apiVersion: 1 });
  const event = { eventId: 'evt-1', type: 'challenge:received', apiVersion: 1, occurredAt: new Date().toISOString(), data: { challengeId: challenge.challengeId } };
  emit(sockets[0], event); emit(sockets[0], event); assert.equal(events.length, 1);
  sockets[0].onclose(); await new Promise(resolve => setTimeout(resolve, 1100));
  sockets[1].onopen(); assert.equal(sockets[1].sent.ticket, 'ticket-2');
  emit(sockets[1], { type: 'ready', userId: targetId, apiVersion: 1 });
  emit(sockets[1], event); assert.equal(events.length, 1); assert.equal(ready, 2);
  socketClient.stop();
  console.log('Competitive client: two accounts, retry, ack, power-ups, ticket, reconnect and deduplication passed');
} finally { await app.close(); }
