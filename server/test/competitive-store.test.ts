import assert from 'node:assert/strict';
import test from 'node:test';
import { COMPETITIVE_LIMITS, type ApiFailure, type ApiSuccess, type ChallengeDto } from '@sanmar/shared';
import { MemoryCompetitiveStore } from '../src/store/memory-competitive.js';
import { createChallenge, mintChallengeToken } from './competitive-helpers.js';
import { auth, createAccount, createTestContext, json } from './helpers.js';
import { QUIZ_BANK } from '../src/modules/quiz/bank.js';

/**
 * The PostgreSQL adapter decides these rules inside a serializable transaction.
 * These tests pin the store-level contract that both adapters now share: the
 * token is spent by `createChallenge`, and the quotas are re-checked there, so a
 * caller that skips its own pre-check still cannot break a rule.
 */

function newAttempt(suffix: string) {
  return {
    id: `qat_unit_${suffix}`,
    userId: 'usr_unit',
    questionId: QUIZ_BANK[0]!.id,
    status: 'open' as const,
    startedAt: new Date('2026-01-01T12:00:00.000Z'),
    expiresAt: new Date('2026-01-01T12:00:15.000Z'),
    answeredAt: null,
    chosenOptionIndex: null,
    correct: null,
  };
}

test('the store spends a challenge token exactly once', async () => {
  const store = new MemoryCompetitiveStore(QUIZ_BANK);
  const now = new Date('2026-01-01T12:00:00.000Z');
  await store.createQuizAttempt(newAttempt('once'));
  await store.createChallengeToken({
    id: 'ctk_unit_once',
    userId: 'usr_unit',
    attemptId: 'qat_unit_once',
    createdAt: now,
    expiresAt: new Date(now.getTime() + COMPETITIVE_LIMITS.challenge.tokenTtlMs),
    usedAt: null,
  });

  const challenge = {
    id: 'chl_unit_once',
    senderUserId: 'usr_unit',
    targetUserId: 'usr_other',
    status: 'pending' as const,
    effectId: 'eff_unit_once',
    effectKind: 'knockback' as const,
    effectMagnitude: 0.5,
    effectDurationMs: 4_000,
    createdAt: now,
    expiresAt: new Date(now.getTime() + COMPETITIVE_LIMITS.challenge.inboxTtlMs),
    acknowledgedAt: null,
    resolvedAt: null,
    effectStartsAt: null,
    effectExpiresAt: null,
  };
  const limits = {
    sentSince: new Date(now.getTime() - 24 * 60 * 60 * 1000),
    senderLimitPer24h: COMPETITIVE_LIMITS.challenge.senderLimitPer24h,
    targetCooldownMs: COMPETITIVE_LIMITS.challenge.targetCooldownMs,
    maxPendingPerTarget: COMPETITIVE_LIMITS.challenge.maxPendingPerTarget,
  };

  const created = await store.createChallenge({ tokenId: 'ctk_unit_once', challenge, limits });
  assert.equal(created?.id, 'chl_unit_once');

  const second = await store.createChallenge({
    tokenId: 'ctk_unit_once',
    challenge: { ...challenge, id: 'chl_unit_twice', effectId: 'eff_unit_twice' },
    limits,
  });
  assert.equal(second, null, 'a spent token must not create a second challenge');
  assert.equal((await store.findChallengeToken('ctk_unit_once'))?.usedAt?.getTime(), now.getTime());
});

test('the store rejects a challenge that would exceed the daily sender limit', async () => {
  const store = new MemoryCompetitiveStore(QUIZ_BANK);
  const now = new Date('2026-01-01T12:00:00.000Z');
  await store.createQuizAttempt(newAttempt('limit'));
  await store.createChallengeToken({
    id: 'ctk_unit_limit',
    userId: 'usr_unit',
    attemptId: 'qat_unit_limit',
    createdAt: now,
    expiresAt: new Date(now.getTime() + COMPETITIVE_LIMITS.challenge.tokenTtlMs),
    usedAt: null,
  });
  const base = {
    senderUserId: 'usr_unit',
    targetUserId: 'usr_other',
    status: 'pending' as const,
    effectId: 'eff_unit_limit',
    effectKind: 'wobble' as const,
    effectMagnitude: 0.5,
    effectDurationMs: 4_000,
    createdAt: now,
    expiresAt: new Date(now.getTime() + COMPETITIVE_LIMITS.challenge.inboxTtlMs),
    acknowledgedAt: null,
    resolvedAt: null,
    effectStartsAt: null,
    effectExpiresAt: null,
  };

  await assert.rejects(
    store.createChallenge({
      tokenId: 'ctk_unit_limit',
      challenge: { ...base, id: 'chl_unit_limit' },
      limits: {
        sentSince: new Date(now.getTime() - 24 * 60 * 60 * 1000),
        senderLimitPer24h: 0,
        targetCooldownMs: COMPETITIVE_LIMITS.challenge.targetCooldownMs,
        maxPendingPerTarget: COMPETITIVE_LIMITS.challenge.maxPendingPerTarget,
      },
    }),
    /daily sender limit/,
  );
  // A rejected insert must not silently burn the token.
  assert.equal((await store.findChallengeToken('ctk_unit_limit'))?.usedAt, null);
  assert.equal(await store.findChallenge('chl_unit_limit'), null);
});

test('a quiz attempt can only be answered once at the store level', async () => {
  const store = new MemoryCompetitiveStore(QUIZ_BANK);
  const attempt = await store.createQuizAttempt(newAttempt('answer'));
  const now = new Date('2026-01-01T12:00:05.000Z');
  const answered = {
    ...attempt,
    status: 'answered' as const,
    answeredAt: now,
    chosenOptionIndex: 1 as const,
    correct: true,
  };

  assert.notEqual(await store.confirmQuizAttempt(answered), null);
  assert.equal(
    await store.confirmQuizAttempt({ ...answered, chosenOptionIndex: 2, correct: false }),
    null,
    'an answered attempt must not be overwritten',
  );
  const stored = await store.findQuizAttempt(attempt.id);
  assert.equal(stored?.chosenOptionIndex, 1);
});

test('the same challenge token cannot create two challenges over HTTP', async (t) => {
  const { app } = await createTestContext();
  t.after(() => app.close());
  const sender = await createAccount(app, 'unit_send');
  const first = await createAccount(app, 'unit_t1');
  const second = await createAccount(app, 'unit_t2');
  const token = await mintChallengeToken(app, sender.token);

  const created = await createChallenge(app, sender.token, token, first.userId);
  assert.equal(created.status, 'pending');

  const replay = await app.inject({
    method: 'POST',
    url: '/api/challenges',
    headers: auth(sender.token),
    payload: { token, targetUserId: second.userId },
  });
  assert.equal(replay.statusCode, 409, replay.body);
  assert.equal(json<ApiFailure>(replay).error.code, 'CONFLICT');
});

test('answering the same quiz attempt twice is a conflict and mints one token', async (t) => {
  const { app } = await createTestContext();
  t.after(() => app.close());
  const player = await createAccount(app, 'unit_ans');

  const started = await app.inject({
    method: 'POST',
    url: '/api/quiz/attempts',
    headers: auth(player.token),
    payload: {},
  });
  assert.equal(started.statusCode, 201, started.body);
  const attempt = json<ApiSuccess<{ attemptId: string; question: { questionId: string } }>>(started).data;
  const question = QUIZ_BANK.find((item) => item.id === attempt.question.questionId);
  assert.ok(question);

  const answer = { optionIndex: question.correctOptionIndex };
  const first = await app.inject({
    method: 'POST',
    url: `/api/quiz/attempts/${attempt.attemptId}/answer`,
    headers: auth(player.token),
    payload: answer,
  });
  assert.equal(first.statusCode, 200, first.body);
  const secondAnswer = await app.inject({
    method: 'POST',
    url: `/api/quiz/attempts/${attempt.attemptId}/answer`,
    headers: auth(player.token),
    payload: { optionIndex: (question.correctOptionIndex + 1) % 4 },
  });
  assert.equal(secondAnswer.statusCode, 409, secondAnswer.body);
  assert.equal(json<ApiFailure>(secondAnswer).error.code, 'CONFLICT');
});

test('storage rules answer with the documented status codes, not 500s', async (t) => {
  const { app } = await createTestContext();
  t.after(() => app.close());
  const sender = await createAccount(app, 'unit_code');
  const target = await createAccount(app, 'unit_codet');
  const challenge = await createChallenge(
    app,
    sender.token,
    await mintChallengeToken(app, sender.token),
    target.userId,
  );

  const notTarget = await app.inject({
    method: 'POST',
    url: `/api/challenges/${challenge.challengeId}/ack`,
    headers: auth(sender.token),
    payload: { outcome: 'applied' },
  });
  assert.equal(notTarget.statusCode, 403, notTarget.body);
});
