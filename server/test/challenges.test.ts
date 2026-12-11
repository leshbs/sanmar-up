import assert from 'node:assert/strict';
import test from 'node:test';
import {
  COMPETITIVE_LIMITS,
  type ApiFailure,
  type ApiSuccess,
  type ChallengeDto,
  type LeaderboardEntry,
  type Page,
  type PlayerProfileDto,
  type TowerSnapshot,
} from '@sanmar/shared';
import {
  ackChallenge,
  createChallenge,
  getInbox,
  mintChallengeToken,
} from './competitive-helpers.js';
import {
  auth,
  createAccount,
  createTestContext,
  json,
  makeActions,
  sendActions,
  startSession,
  submitScore,
} from './helpers.js';

test('a correct quiz answer creates one pending challenge and notifies only the target', async (t) => {
  const { app, events } = await createTestContext();
  t.after(() => app.close());
  const sender = await createAccount(app, 'chal_send');
  const target = await createAccount(app, 'chal_targ');

  const challenge = await createChallenge(
    app,
    sender.token,
    await mintChallengeToken(app, sender.token),
    target.userId,
  );

  assert.equal(challenge.status, 'pending');
  assert.equal(challenge.sender.userId, sender.userId);
  assert.equal(challenge.sender.username, sender.username);
  assert.equal(challenge.target.userId, target.userId);
  assert.equal(challenge.target.username, target.username);
  assert.equal(challenge.effect.startsAt, null);
  assert.equal(challenge.effect.expiresAt, null);
  assert.ok(challenge.effect.magnitude >= COMPETITIVE_LIMITS.effect.minMagnitude);
  assert.ok(challenge.effect.magnitude <= COMPETITIVE_LIMITS.effect.maxMagnitude);
  assert.ok(challenge.effect.durationMs >= COMPETITIVE_LIMITS.effect.minDurationMs);
  assert.ok(challenge.effect.durationMs <= COMPETITIVE_LIMITS.effect.maxDurationMs);

  const targetEvents = events.forUser(target.userId);
  assert.equal(targetEvents.length, 1);
  assert.equal(targetEvents[0]!.event.type, 'challenge:received');
  assert.deepEqual(targetEvents[0]!.event.data, { challengeId: challenge.challengeId });
  assert.equal(events.forUser(sender.userId).length, 0);

  const targetInbox = await getInbox(app, target.token);
  assert.equal(targetInbox.items.length, 1);
  assert.equal(targetInbox.items[0]!.challengeId, challenge.challengeId);
  assert.equal((await getInbox(app, sender.token)).items.length, 0);
});

test('the target applies the effect exactly once and the sender is notified', async (t) => {
  const { app, events } = await createTestContext();
  t.after(() => app.close());
  const sender = await createAccount(app, 'ack_send');
  const target = await createAccount(app, 'ack_targ');
  const challenge = await createChallenge(
    app,
    sender.token,
    await mintChallengeToken(app, sender.token),
    target.userId,
  );

  const applied = await ackChallenge(app, target.token, challenge.challengeId, 'applied');
  assert.equal(applied.status, 'applied');
  assert.ok(applied.effect.startsAt);
  assert.ok(applied.effect.expiresAt);
  assert.equal(
    Date.parse(applied.effect.expiresAt) - Date.parse(applied.effect.startsAt),
    applied.effect.durationMs,
  );
  assert.equal(applied.acknowledgedAt, applied.resolvedAt);

  const senderEvents = events.forUser(sender.userId);
  assert.equal(senderEvents.length, 1);
  assert.equal(senderEvents[0]!.event.type, 'challenge:resolved');
  assert.deepEqual(senderEvents[0]!.event.data, {
    challengeId: challenge.challengeId,
    status: 'applied',
  });

  // Replaying the same outcome is idempotent and must not publish twice.
  const replay = await ackChallenge(app, target.token, challenge.challengeId, 'applied');
  assert.equal(replay.status, 'applied');
  assert.equal(replay.effect.startsAt, applied.effect.startsAt);
  assert.equal(events.forUser(sender.userId).length, 1);

  const conflicting = await app.inject({
    method: 'POST',
    url: `/api/challenges/${challenge.challengeId}/ack`,
    headers: auth(target.token),
    payload: { outcome: 'declined' },
  });
  assert.equal(conflicting.statusCode, 409, conflicting.body);
  assert.equal(json<ApiFailure>(conflicting).error.code, 'CONFLICT');
});

test('a challenge token can be spent only once', async (t) => {
  const { app, competitiveStore } = await createTestContext();
  t.after(() => app.close());
  const sender = await createAccount(app, 'token_once');
  const firstTarget = await createAccount(app, 'token_t1');
  const secondTarget = await createAccount(app, 'token_t2');
  const token = await mintChallengeToken(app, sender.token);

  await createChallenge(app, sender.token, token, firstTarget.userId);
  const again = await app.inject({
    method: 'POST',
    url: '/api/challenges',
    headers: auth(sender.token),
    payload: { token, targetUserId: secondTarget.userId },
  });

  assert.equal(again.statusCode, 409, again.body);
  assert.equal((await getInbox(app, secondTarget.token)).items.length, 0);
  assert.notEqual(await competitiveStore.findChallengeToken(token), null);
});

test('replaying a create with the same idempotency key returns the same challenge', async (t) => {
  const { app } = await createTestContext();
  t.after(() => app.close());
  const sender = await createAccount(app, 'idem_send');
  const target = await createAccount(app, 'idem_targ');
  const token = await mintChallengeToken(app, sender.token);
  const headers = { ...auth(sender.token), 'idempotency-key': 'chal-replay-key' };
  const payload = { token, targetUserId: target.userId };

  const first = await app.inject({ method: 'POST', url: '/api/challenges', headers, payload });
  assert.equal(first.statusCode, 201, first.body);
  const second = await app.inject({ method: 'POST', url: '/api/challenges', headers, payload });
  assert.equal(second.statusCode, 201, second.body);

  const firstBody = json<ApiSuccess<ChallengeDto>>(first).data;
  const secondBody = json<ApiSuccess<ChallengeDto>>(second).data;
  assert.equal(secondBody.challengeId, firstBody.challengeId);
  assert.equal((await getInbox(app, target.token)).items.length, 1);
});

test('an ack idempotency key is scoped per challenge', async (t) => {
  const { app, clock } = await createTestContext();
  t.after(() => app.close());
  const sender = await createAccount(app, 'acks_send');
  const target = await createAccount(app, 'acks_targ');

  const first = await createChallenge(
    app,
    sender.token,
    await mintChallengeToken(app, sender.token),
    target.userId,
  );
  const headers = { ...auth(target.token), 'idempotency-key': 'shared-ack-key' };
  const applied = await app.inject({
    method: 'POST',
    url: `/api/challenges/${first.challengeId}/ack`,
    headers,
    payload: { outcome: 'applied' },
  });
  assert.equal(applied.statusCode, 200, applied.body);

  clock.advanceMs(COMPETITIVE_LIMITS.challenge.targetCooldownMs + 1000);
  const second = await createChallenge(
    app,
    sender.token,
    await mintChallengeToken(app, sender.token),
    target.userId,
  );

  // Reusing the key on another challenge must not replay the first response.
  const declined = await app.inject({
    method: 'POST',
    url: `/api/challenges/${second.challengeId}/ack`,
    headers,
    payload: { outcome: 'declined' },
  });
  assert.equal(declined.statusCode, 200, declined.body);
  const body = json<ApiSuccess<ChallengeDto>>(declined).data;
  assert.equal(body.challengeId, second.challengeId);
  assert.equal(body.status, 'declined');
});

test('a token is bound to its player and expires', async (t) => {
  const { app, clock } = await createTestContext();
  t.after(() => app.close());
  const owner = await createAccount(app, 'token_owner');
  const other = await createAccount(app, 'token_other');
  const target = await createAccount(app, 'token_target');
  const token = await mintChallengeToken(app, owner.token);

  const stolen = await app.inject({
    method: 'POST',
    url: '/api/challenges',
    headers: auth(other.token),
    payload: { token, targetUserId: target.userId },
  });
  assert.equal(stolen.statusCode, 403, stolen.body);

  clock.advanceMs(COMPETITIVE_LIMITS.challenge.tokenTtlMs + 1);
  const late = await app.inject({
    method: 'POST',
    url: '/api/challenges',
    headers: auth(owner.token),
    payload: { token, targetUserId: target.userId },
  });
  assert.equal(late.statusCode, 410, late.body);
  assert.equal(json<ApiFailure>(late).error.code, 'EXPIRED');
});

test('self-target, unknown target and malformed requests are rejected without spending the token', async (t) => {
  const { app } = await createTestContext();
  t.after(() => app.close());
  const sender = await createAccount(app, 'guard_send');
  const target = await createAccount(app, 'guard_targ');
  const token = await mintChallengeToken(app, sender.token);

  const self = await app.inject({
    method: 'POST',
    url: '/api/challenges',
    headers: auth(sender.token),
    payload: { token, targetUserId: sender.userId },
  });
  assert.equal(self.statusCode, 400, self.body);

  const unknown = await app.inject({
    method: 'POST',
    url: '/api/challenges',
    headers: auth(sender.token),
    payload: { token, targetUserId: 'usr_does_not_exist' },
  });
  assert.equal(unknown.statusCode, 404, unknown.body);

  const malformed = await app.inject({
    method: 'POST',
    url: '/api/challenges',
    headers: auth(sender.token),
    payload: { token, targetUserId: target.userId, extra: true },
  });
  assert.equal(malformed.statusCode, 400, malformed.body);

  // None of the failed attempts consumed the token.
  const accepted = await createChallenge(app, sender.token, token, target.userId);
  assert.equal(accepted.status, 'pending');
});

test('target protection cooldown blocks a second challenge until it elapses', async (t) => {
  const { app, clock } = await createTestContext();
  t.after(() => app.close());
  const sender = await createAccount(app, 'cool_send');
  const target = await createAccount(app, 'cool_targ');

  const first = await createChallenge(
    app,
    sender.token,
    await mintChallengeToken(app, sender.token),
    target.userId,
  );
  await ackChallenge(app, target.token, first.challengeId, 'declined');

  const secondToken = await mintChallengeToken(app, sender.token);
  const blocked = await app.inject({
    method: 'POST',
    url: '/api/challenges',
    headers: auth(sender.token),
    payload: { token: secondToken, targetUserId: target.userId },
  });
  assert.equal(blocked.statusCode, 409, blocked.body);
  const details = json<ApiFailure>(blocked).error.details as { retryAfterMs: number };
  assert.ok(details.retryAfterMs > 0);
  assert.ok(details.retryAfterMs <= COMPETITIVE_LIMITS.challenge.targetCooldownMs);

  // The old token expires with the cooldown, so a fresh correct answer is needed.
  clock.advanceMs(COMPETITIVE_LIMITS.challenge.targetCooldownMs);
  const freshToken = await mintChallengeToken(app, sender.token);
  const allowed = await createChallenge(app, sender.token, freshToken, target.userId);
  assert.equal(allowed.status, 'pending');
});

test('the sender daily limit applies across targets', async (t) => {
  const { app } = await createTestContext();
  t.after(() => app.close());
  const sender = await createAccount(app, 'daily_send');

  for (let index = 0; index < COMPETITIVE_LIMITS.challenge.senderLimitPer24h; index += 1) {
    const target = await createAccount(app, `daily_t${index}`);
    await createChallenge(
      app,
      sender.token,
      await mintChallengeToken(app, sender.token),
      target.userId,
    );
  }

  const extraTarget = await createAccount(app, 'daily_extra');
  const extraToken = await mintChallengeToken(app, sender.token);
  const blocked = await app.inject({
    method: 'POST',
    url: '/api/challenges',
    headers: auth(sender.token),
    payload: { token: extraToken, targetUserId: extraTarget.userId },
  });
  assert.equal(blocked.statusCode, 429, blocked.body);
  assert.equal(json<ApiFailure>(blocked).error.code, 'RATE_LIMITED');
});

test('a challenge whose inbox TTL passed can no longer be acknowledged', async (t) => {
  const { app, clock, events } = await createTestContext();
  t.after(() => app.close());
  const sender = await createAccount(app, 'exp_send');
  const target = await createAccount(app, 'exp_targ');
  const challenge = await createChallenge(
    app,
    sender.token,
    await mintChallengeToken(app, sender.token),
    target.userId,
  );

  clock.advanceMs(COMPETITIVE_LIMITS.challenge.inboxTtlMs + 1);
  const late = await app.inject({
    method: 'POST',
    url: `/api/challenges/${challenge.challengeId}/ack`,
    headers: auth(target.token),
    payload: { outcome: 'applied' },
  });
  assert.equal(late.statusCode, 410, late.body);
  assert.equal(json<ApiFailure>(late).error.code, 'EXPIRED');

  const read = await app.inject({
    method: 'GET',
    url: `/api/challenges/${challenge.challengeId}`,
    headers: auth(target.token),
  });
  assert.equal(read.statusCode, 200, read.body);
  const stored = json<ApiSuccess<ChallengeDto>>(read).data;
  assert.equal(stored.status, 'expired');
  assert.equal(stored.effect.startsAt, null);
  assert.equal(stored.resolvedAt, clock.now().toISOString());
  assert.equal(events.forUser(sender.userId).length, 0);
});

test('inbox pagination and status filters', async (t) => {
  const { app, clock } = await createTestContext();
  t.after(() => app.close());
  const sender = await createAccount(app, 'page_send');
  const target = await createAccount(app, 'page_targ');

  for (let index = 0; index < 3; index += 1) {
    const challenge = await createChallenge(
      app,
      sender.token,
      await mintChallengeToken(app, sender.token),
      target.userId,
    );
    await ackChallenge(app, target.token, challenge.challengeId, index < 2 ? 'applied' : 'declined');
    clock.advanceMs(COMPETITIVE_LIMITS.challenge.targetCooldownMs + 1000);
  }

  const pageOne = await getInbox(app, target.token, { limit: 2 });
  assert.equal(pageOne.items.length, 2);
  assert.ok(pageOne.nextCursor);
  assert.equal(pageOne.items[0]!.status, 'declined');

  const pageTwo = await getInbox(app, target.token, { limit: 2, cursor: pageOne.nextCursor! });
  assert.equal(pageTwo.items.length, 1);
  assert.equal(pageTwo.nextCursor, null);

  const applied = await getInbox(app, target.token, { status: 'applied' });
  assert.equal(applied.items.length, 2);
  assert.equal(applied.items.every((item) => item.status === 'applied'), true);
});

test('leaderboard to acknowledged effect: two-account end-to-end', async (t) => {
  const { app, store } = await createTestContext();
  t.after(() => app.close());
  const challenger = await createAccount(app, 'flow_chal');
  const builder = await createAccount(app, 'flow_build');

  const session = await startSession(app, builder.token);
  await sendActions(app, builder.token, session.sessionId, makeActions(5));
  const score = await submitScore(app, builder.token, session.sessionId, 120, 5);
  assert.equal(score.status, 'pending');
  // Historical fixture for ranking; submission itself must remain pending.
  await store.updateScore(score.id, { status: 'verified', verifiedAt: app.clock.now(), rejectionCode: null });
  await store.setVerifiedPersonalBest(builder.userId, 120);

  const snapshot = await app.inject({
    method: 'PUT',
    url: `/api/game/sessions/${session.sessionId}/tower`,
    headers: auth(builder.token),
    payload: {
      rulesetId: 'standard',
      rulesetVersion: '1.0.0',
      currentHeightM: 0,
      totalBlockCount: 0,
      clientRevision: 1,
      activeChunk: null,
    },
  });
  assert.equal(snapshot.statusCode, 200, snapshot.body);

  const board = await app.inject({
    method: 'GET',
    url: '/api/leaderboard/global?window=all_time',
    headers: auth(challenger.token),
  });
  assert.equal(board.statusCode, 200, board.body);
  const entries = json<ApiSuccess<Page<LeaderboardEntry>>>(board).data.items;
  assert.equal(entries.some((entry) => entry.userId === builder.userId), true);

  const tower = await app.inject({
    method: 'GET',
    url: `/api/player/${builder.userId}/tower`,
    headers: auth(challenger.token),
  });
  assert.equal(tower.statusCode, 200, tower.body);
  const towerBody = json<ApiSuccess<{ snapshot: TowerSnapshot | null }>>(tower);
  assert.equal(towerBody.data.snapshot?.userId, builder.userId);

  const challenge = await createChallenge(
    app,
    challenger.token,
    await mintChallengeToken(app, challenger.token),
    builder.userId,
  );
  const inbox = await getInbox(app, builder.token);
  assert.equal(inbox.items[0]!.challengeId, challenge.challengeId);

  const applied = await ackChallenge(app, builder.token, challenge.challengeId, 'applied');
  assert.equal(applied.status, 'applied');

  const resolved = await app.inject({
    method: 'GET',
    url: `/api/challenges/${challenge.challengeId}`,
    headers: auth(challenger.token),
  });
  assert.equal(resolved.statusCode, 200, resolved.body);
  assert.equal(json<ApiSuccess<ChallengeDto>>(resolved).data.status, 'applied');

  // Challenges never write score state: the builder keeps the verified score,
  // and the challenger gains no personal best.
  const builderProfile = await app.inject({
    method: 'GET',
    url: '/api/player/profile',
    headers: auth(builder.token),
  });
  assert.equal(
    json<ApiSuccess<PlayerProfileDto>>(builderProfile).data.verifiedPersonalBestM,
    120,
  );
  const challengerProfile = await app.inject({
    method: 'GET',
    url: '/api/player/profile',
    headers: auth(challenger.token),
  });
  assert.equal(
    json<ApiSuccess<PlayerProfileDto>>(challengerProfile).data.verifiedPersonalBestM,
    null,
  );
});

test('concurrent acknowledgements resolve the challenge once', async (t) => {
  const { app, events } = await createTestContext();
  t.after(() => app.close());
  const sender = await createAccount(app, 'race_send');
  const target = await createAccount(app, 'race_targ');
  const challenge = await createChallenge(
    app,
    sender.token,
    await mintChallengeToken(app, sender.token),
    target.userId,
  );

  const [first, second] = await Promise.all([
    app.inject({
      method: 'POST',
      url: `/api/challenges/${challenge.challengeId}/ack`,
      headers: auth(target.token),
      payload: { outcome: 'applied' },
    }),
    app.inject({
      method: 'POST',
      url: `/api/challenges/${challenge.challengeId}/ack`,
      headers: auth(target.token),
      payload: { outcome: 'declined' },
    }),
  ]);

  assert.deepEqual(
    [first.statusCode, second.statusCode].sort((a, b) => a - b),
    [200, 409],
  );
  assert.equal(events.forUser(sender.userId).length, 1);

  const stored = await app.inject({
    method: 'GET',
    url: `/api/challenges/${challenge.challengeId}`,
    headers: auth(target.token),
  });
  const status = json<ApiSuccess<ChallengeDto>>(stored).data.status;
  assert.ok(status === 'applied' || status === 'declined');
});
