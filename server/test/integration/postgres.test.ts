import assert from 'node:assert/strict';
import test from 'node:test';

/**
 * Optional PostgreSQL integration test. It is skipped unless DATABASE_URL is
 * set, e.g. `DATABASE_URL=postgresql://... npm run test:integration`.
 * CI should run this against a disposable database after `prisma migrate deploy`.
 */
const databaseUrl = process.env.DATABASE_URL;
const enabled = Boolean(databaseUrl);

test(
  'PrismaStore persists users, sessions, actions, scores and snapshots',
  { skip: !enabled, timeout: 60_000 },
  async () => {
    const { loadConfig } = await import('../../src/config.js');
    const { PrismaStore } = await import('../../src/store/prisma.js');
    const { cloneRulesetConfig, STANDARD_RULESET } = await import('@sanmar/shared');

    const config = loadConfig({ ...process.env, STORE: 'prisma' });
    const store = await PrismaStore.connect(config);
    const suffix = `${Date.now()}_${Math.floor(Math.random() * 1e6)}`;
    const userId = `usr_it_${suffix}`;
    const sessionId = `ses_it_${suffix}`;
    const now = new Date();

    try {
      const user = await store.createUser({
        id: userId,
        username: `it_${suffix}`.slice(0, 24),
        email: `it_${suffix}@example.com`,
        passwordHash: 'hash',
        avatarUrl: null,
        verifiedPersonalBestM: null,
      });
      assert.equal(user.id, userId);
      assert.equal((await store.findUserByEmail(user.email))?.id, userId);

      const session = await store.createSession({
        id: sessionId,
        userId,
        rulesetId: STANDARD_RULESET.rulesetId,
        rulesetVersion: STANDARD_RULESET.rulesetVersion,
        seed: 'seed',
        status: 'active',
        startedAt: now,
        finishedAt: null,
        acceptedThroughSeq: 0,
        config: cloneRulesetConfig(STANDARD_RULESET.config),
      });
      assert.equal(session.id, sessionId);

      const accepted = await store.appendActions(sessionId, [
        {
          sessionId,
          seq: 1,
          tick: 10,
          kind: 'move',
          payload: { xWorldPx: 1 },
          createdAt: now,
        },
      ]);
      assert.equal(accepted, 1);

      const next = { sessionId, seq: 2, tick: 9, kind: 'move', payload: { xWorldPx: 2 }, createdAt: now };
      await assert.rejects(store.appendActions(sessionId, [next]));
      assert.equal((await store.findSessionById(sessionId))?.acceptedThroughSeq, 1);
      assert.equal(await store.appendActions(sessionId, [{ ...next, tick: 10 }]), 2);

      const score = await store.createScore({
        id: `scr_it_${suffix}`,
        userId,
        sessionId,
        rulesetId: STANDARD_RULESET.rulesetId,
        heightM: 120,
        achievedAt: now,
        achievedAtTick: 10,
        lastActionSeq: 1,
        status: 'pending',
        verifiedAt: null,
        rejectionCode: null,
      });
      await store.updateScore(score.id, {
        status: 'verified',
        verifiedAt: now,
        rejectionCode: null,
      });
      await store.setVerifiedPersonalBest(userId, 120);
      assert.equal((await store.findUserById(userId))?.verifiedPersonalBestM, 120);

      const board = await store.listAllVerifiedScores(STANDARD_RULESET.rulesetId, null);
      assert.ok(board.some((row) => row.userId === userId && row.heightM === 120));

      const snapshot = await store.saveSnapshot({
        userId,
        sessionId,
        rulesetId: STANDARD_RULESET.rulesetId,
        rulesetVersion: STANDARD_RULESET.rulesetVersion,
        currentHeightM: 120,
        totalBlockCount: 3,
        clientRevision: 1,
        activeChunk: {
          chunkIndex: 1,
          startHeightM: 100,
          endHeightM: 200,
          blocks: [],
        },
      });
      assert.equal(snapshot.revision, 1);
      assert.equal((await store.getSnapshotByUserId(userId))?.currentHeightM, 120);

      const finished = await store.finishSession(sessionId, new Date(), 1);
      assert.equal(finished.status, 'finished');
    } finally {
      await store.disconnect();
    }
  },
);
