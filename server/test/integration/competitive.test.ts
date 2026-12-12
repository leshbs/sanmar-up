import assert from 'node:assert/strict';
import test from 'node:test';

/**
 * Optional PostgreSQL test for the competitive adapter. Skipped unless
 * DATABASE_URL is set, e.g. `DATABASE_URL=postgresql://... npm run test:integration`
 * after `npm run prisma:deploy`. It asserts the invariants that the memory
 * adapter cannot enforce across concurrent requests.
 */
const databaseUrl = process.env.DATABASE_URL;
const enabled = Boolean(databaseUrl);

test('continue quiz persists and serializes retries across PostgreSQL store instances', { skip: !enabled, timeout: 60_000 }, async () => {
  const { loadConfig } = await import('../../src/config.js');
  const { PrismaStore } = await import('../../src/store/prisma.js');
  const { ContinueQuizStore } = await import('../../src/modules/quiz/continue-quiz.js');
  const { QUIZ_BANK } = await import('../../src/modules/quiz/bank.js');
  const { cloneRulesetConfig, STANDARD_RULESET } = await import('@sanmar/shared');
  const config = loadConfig({ ...process.env, STORE: 'prisma' });
  const core = await PrismaStore.connect(config);
  const first = new ContinueQuizStore(config);
  const second = new ContinueQuizStore(config);
  const suffix = `${Date.now()}_${Math.floor(Math.random() * 1e6)}`;
  const userId = `usr_cq_${suffix}`, sessionId = `ses_cq_${suffix}`, now = new Date();
  try {
    await core.createUser({ id: userId, username: `cq_${suffix}`.slice(0,24), email: `cq_${suffix}@example.com`, passwordHash: 'hash', avatarUrl: null, verifiedPersonalBestM: null });
    await core.createSession({ id: sessionId, userId, engineVersion: 'test', rulesetId: STANDARD_RULESET.rulesetId, rulesetVersion: STANDARD_RULESET.rulesetVersion, seed: 'seed', status: 'active', startedAt: now, finishedAt: null, acceptedThroughSeq: 0, config: cloneRulesetConfig(STANDARD_RULESET.config) });
    const [a, b] = await Promise.all([first.start(userId, sessionId, 'key', QUIZ_BANK, now), second.start(userId, sessionId, 'key', QUIZ_BANK, now)]);
    assert.equal(a.attemptId, b.attemptId);
    await assert.rejects(second.start(userId, sessionId, 'new-key', QUIZ_BANK, now));
    let current = await second.get(userId, sessionId, a.attemptId, now);
    for (let i = 0; i < 3; i++) {
      const question = QUIZ_BANK.find(q => q.id === current.question?.questionId)!;
      const [one, retry] = await Promise.all([first.answer(userId, sessionId, a.attemptId, i, question.correctOptionIndex, now), second.answer(userId, sessionId, a.attemptId, i, question.correctOptionIndex, now)]);
      assert.deepEqual(one, retry);
      current = one;
    }
    assert.equal(current.status, 'passed');
    const claims = await Promise.allSettled([first.consume(userId, sessionId, a.attemptId, 'claim-a', now), second.consume(userId, sessionId, a.attemptId, 'claim-b', now)]);
    assert.equal(claims.filter(result => result.status === 'fulfilled').length, 1);
    const winningKey = claims[0]?.status === 'fulfilled' ? 'claim-a' : 'claim-b';
    assert.deepEqual(await second.consume(userId, sessionId, a.attemptId, winningKey, now), { attemptId: a.attemptId, consumed: true });
    await first.close();
    assert.equal((await second.get(userId, sessionId, a.attemptId, now)).status, 'passed');
    await assert.rejects(second.start(userId, sessionId, 'later', QUIZ_BANK, new Date(now.getTime() + 59 * 60_000)));
    assert.equal((await second.start(userId, sessionId, 'after', QUIZ_BANK, new Date(now.getTime() + 60 * 60_000))).status, 'open');
  } finally { await first.close(); await second.close(); await core.disconnect(); }
});

test(
  'PrismaCompetitiveStore enforces token, quota and attempt rules in the database',
  { skip: !enabled, timeout: 60_000 },
  async () => {
    const { loadConfig } = await import('../../src/config.js');
    const { PrismaStore } = await import('../../src/store/prisma.js');
    const { PrismaCompetitiveStore } = await import('../../src/store/prisma-competitive.js');
    const { QUIZ_BANK } = await import('../../src/modules/quiz/bank.js');
    const { COMPETITIVE_LIMITS } = await import('@sanmar/shared');

    const config = loadConfig({ ...process.env, STORE: 'prisma' });
    const core = await PrismaStore.connect(config);
    const store = await PrismaCompetitiveStore.connect(config);
    const suffix = `${Date.now()}_${Math.floor(Math.random() * 1e6)}`;
    const senderId = `usr_itc_s_${suffix}`;
    const targetId = `usr_itc_t_${suffix}`;
    const now = new Date();

    const makeUser = (id: string, username: string) => ({
      id,
      username,
      email: `${id}@example.com`,
      passwordHash: 'hash',
      avatarUrl: null,
      verifiedPersonalBestM: null,
    });

    try {
      await core.createUser(makeUser(senderId, `itcs_${suffix}`.slice(0, 24)));
      await core.createUser(makeUser(targetId, `itct_${suffix}`.slice(0, 24)));

      // Seeding is idempotent and the bank is readable back with its answer key.
      await store.seedQuizQuestions(QUIZ_BANK);
      await store.seedQuizQuestions(QUIZ_BANK);
      const questions = await store.listActiveQuizQuestions();
      assert.ok(questions.length >= QUIZ_BANK.length);
      const original = QUIZ_BANK[0]!;
      const reloaded = await store.findQuizQuestion(original.id);
      assert.deepEqual(reloaded?.options, [...original.options]);
      assert.equal(reloaded?.correctOptionIndex, original.correctOptionIndex);

      const attempt = await store.createQuizAttempt({
        id: `qat_itc_${suffix}`,
        userId: senderId,
        questionId: original.id,
        status: 'open',
        startedAt: now,
        expiresAt: new Date(now.getTime() + COMPETITIVE_LIMITS.quiz.attemptTtlMs),
        answeredAt: null,
        chosenOptionIndex: null,
        correct: null,
      });
      assert.equal(attempt.id, `qat_itc_${suffix}`);

      // A second open attempt is refused by the database, not by the caller.
      await assert.rejects(
        store.createQuizAttempt({
          ...attempt,
          id: `qat_itc_2_${suffix}`,
        }),
        /open quiz attempt/i,
      );

      // Only one answer can win.
      const answered = {
        ...attempt,
        status: 'answered' as const,
        answeredAt: new Date(now.getTime() + 1_000),
        chosenOptionIndex: original.correctOptionIndex,
        correct: true,
      };
      assert.notEqual(await store.confirmQuizAttempt(answered), null);
      assert.equal(await store.confirmQuizAttempt({ ...answered, correct: false }), null);

      const tokenId = `ctk_itc_${suffix}`;
      await store.createChallengeToken({
        id: tokenId,
        userId: senderId,
        attemptId: attempt.id,
        createdAt: now,
        expiresAt: new Date(now.getTime() + COMPETITIVE_LIMITS.challenge.tokenTtlMs),
        usedAt: null,
      });

      const challenge = {
        id: `chl_itc_${suffix}`,
        senderUserId: senderId,
        targetUserId: targetId,
        status: 'pending' as const,
        effectId: `eff_itc_${suffix}`,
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

      const created = await store.createChallenge({ tokenId, challenge, limits });
      assert.equal(created?.id, challenge.id);
      const replay = await store.createChallenge({
        tokenId,
        challenge: { ...challenge, id: `chl_itc2_${suffix}`, effectId: `eff_itc2_${suffix}` },
        limits,
      });
      assert.equal(replay, null, 'a spent token must not create a second challenge');

      // Acknowledging twice keeps the first outcome.
      const resolved = await store.resolvePendingChallenge(challenge.id, {
        status: 'applied',
        acknowledgedAt: new Date(now.getTime() + 2_000),
        resolvedAt: new Date(now.getTime() + 2_000),
        effectStartsAt: new Date(now.getTime() + 2_000),
        effectExpiresAt: new Date(now.getTime() + 6_000),
      });
      assert.equal(resolved?.status, 'applied');
      assert.equal(
        await store.resolvePendingChallenge(challenge.id, {
          status: 'declined',
          acknowledgedAt: new Date(now.getTime() + 3_000),
          resolvedAt: new Date(now.getTime() + 3_000),
          effectStartsAt: null,
          effectExpiresAt: null,
        }),
        null,
      );

      const inbox = await store.listChallengesForTarget(targetId, undefined, 0, 10);
      assert.ok(inbox.total >= 1);
      assert.ok(inbox.items.some((item) => item.id === challenge.id && item.status === 'applied'));

      // The daily sender quota is re-checked inside the insert transaction.
      const secondAttemptId = `qat_itc_l_${suffix}`;
      await store.createQuizAttempt({
        id: secondAttemptId,
        userId: senderId,
        questionId: original.id,
        status: 'open',
        startedAt: new Date(now.getTime() + 60_000),
        expiresAt: new Date(now.getTime() + 60_000 + COMPETITIVE_LIMITS.quiz.attemptTtlMs),
        answeredAt: null,
        chosenOptionIndex: null,
        correct: null,
      });
      const secondTokenId = `ctk_itc_l_${suffix}`;
      await store.createChallengeToken({
        id: secondTokenId,
        userId: senderId,
        attemptId: secondAttemptId,
        createdAt: new Date(now.getTime() + 60_000),
        expiresAt: new Date(now.getTime() + 660_000),
        usedAt: null,
      });
      await assert.rejects(
        store.createChallenge({
          tokenId: secondTokenId,
          challenge: {
            ...challenge,
            id: `chl_itc_l_${suffix}`,
            effectId: `eff_itc_l_${suffix}`,
            createdAt: new Date(now.getTime() + 60_000),
            expiresAt: new Date(now.getTime() + 60_000 + COMPETITIVE_LIMITS.challenge.inboxTtlMs),
          },
          limits: { ...limits, senderLimitPer24h: 1 },
        }),
        /daily challenge limit/i,
      );
    } finally {
      await store.disconnect();
      await core.disconnect();
    }
  },
);
