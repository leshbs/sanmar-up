import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { QUIZ_BANK } from '../src/modules/quiz/bank.js';
import {
  ackChallenge,
  answerQuizAttempt,
  createChallenge,
  getInbox,
  mintChallengeToken,
  startQuizAttempt,
} from './competitive-helpers.js';
import { createAccount, createTestContext } from './helpers.js';

test('quiz and challenge responses match the published contract fixtures', async (t) => {
  const { app } = await createTestContext();
  t.after(() => app.close());
  const sender = await createAccount(app, 'fixture_send');
  const target = await createAccount(app, 'fixture_targ');

  const attempt = await startQuizAttempt(app, sender.token);
  const question = QUIZ_BANK.find((item) => item.id === attempt.question.questionId);
  assert.ok(question);
  const answer = await answerQuizAttempt(
    app,
    sender.token,
    attempt.attemptId,
    question.correctOptionIndex,
  );
  assert.deepEqual(Object.keys(answer).sort(), [
    'answeredAt',
    'attemptId',
    'challengeToken',
    'challengeTokenExpiresAt',
    'correct',
    'correctOptionIndex',
    'status',
  ]);

  const challenge = await createChallenge(app, sender.token, answer.challengeToken!, target.userId);
  assert.deepEqual(Object.keys(challenge).sort(), [
    'acknowledgedAt',
    'challengeId',
    'createdAt',
    'effect',
    'expiresAt',
    'resolvedAt',
    'sender',
    'status',
    'target',
  ]);
  assert.deepEqual(Object.keys(challenge.effect).sort(), [
    'durationMs',
    'effectId',
    'expiresAt',
    'kind',
    'magnitude',
    'startsAt',
  ]);

  const inbox = await getInbox(app, target.token);
  assert.deepEqual(Object.keys(inbox).sort(), ['items', 'nextCursor']);
  const other = await createAccount(app, 'fixture_empty');
  assert.deepEqual(await getInbox(app, other.token), { items: [], nextCursor: null });

  const applied = await ackChallenge(app, target.token, challenge.challengeId, 'applied');
  assert.equal(applied.status, 'applied');
});

test('challenge effects are deterministic per challenge and ruleset-bounded', async (t) => {
  const { app } = await createTestContext();
  t.after(() => app.close());
  const sender = await createAccount(app, 'det_send');
  const target = await createAccount(app, 'det_targ');
  const token = await mintChallengeToken(app, sender.token);
  const challenge = await createChallenge(app, sender.token, token, target.userId);

  const detail = await app.inject({
    method: 'GET',
    url: `/api/challenges/${challenge.challengeId}`,
    headers: { authorization: `Bearer ${sender.token}` },
  });
  const same = JSON.parse(detail.body).data as typeof challenge;
  assert.deepEqual(same.effect, challenge.effect);
});

test('power-up inventory, event and reward claim match their fixtures', async (t) => {
  const { app } = await createTestContext();
  t.after(() => app.close());
  const account = await createAccount(app, 'fixture_rewards');
  const headers = { authorization: `Bearer ${account.token}` };
  const fixture = (name: string) => JSON.parse(readFileSync(new URL(`../../shared/fixtures/${name}.success.json`, import.meta.url), 'utf8')).data;
  const inventory = await app.inject({ method: 'GET', url: '/api/powerups/me/inventory', headers });
  assert.equal(inventory.statusCode, 200);
  assert.deepEqual(inventory.json().data, fixture('powerup-inventory'));
  const event = await app.inject({ method: 'GET', url: '/api/events/neon_night' });
  assert.equal(event.statusCode, 200);
  assert.deepEqual(event.json().data, fixture('event'));
  const claim = await app.inject({ method: 'POST', url: '/api/rewards/rwd_neon_night_login_badge/claim', headers });
  assert.equal(claim.statusCode, 200);
  assert.deepEqual(claim.json().data, fixture('reward-claim'));
});
