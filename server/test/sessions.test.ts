import assert from 'node:assert/strict';
import test from 'node:test';
import type { ApiSuccess, ActiveSessionDto, FinishSessionDto, SessionDto } from '@sanmar/shared';
import {
  auth,
  createAccount,
  createTestContext,
  json,
  makeActions,
  sendActions,
  startSession,
} from './helpers.js';

test('creates one active session, enforces ordering and finishes idempotently', async (t) => {
  const { app } = await createTestContext();
  t.after(() => app.close());
  const account = await createAccount(app, 'sessions');

  const session = await startSession(app, account.token);
  assert.match(session.sessionId, /^ses_/);
  assert.equal(session.rulesetId, 'standard');
  assert.equal(session.rulesetVersion, '1.0.0');
  assert.equal(session.engineVersion, 'd2-matter-0.1.0');
  assert.equal(session.config.chunkHeightM, 100);
  assert.match(session.seed, /^[0-9a-f]{32}$/);

  const second = await app.inject({
    method: 'POST',
    url: '/api/game/sessions',
    headers: auth(account.token),
    payload: { rulesetId: 'standard' },
  });
  assert.equal(second.statusCode, 409);

  const active = await app.inject({
    method: 'GET',
    url: '/api/game/sessions/active',
    headers: auth(account.token),
  });
  assert.equal(active.statusCode, 200);
  const activeBody = json<ApiSuccess<ActiveSessionDto>>(active);
  assert.equal(activeBody.data.session?.sessionId, session.sessionId);
  assert.equal(activeBody.data.session?.engineVersion, session.engineVersion);

  const firstBatch = await sendActions(app, account.token, session.sessionId, makeActions(2));
  assert.deepEqual(firstBatch, { acceptedThroughSeq: 2 });

  // Re-sending the same actions is idempotent at the seq level.
  const replay = await sendActions(app, account.token, session.sessionId, makeActions(2));
  assert.deepEqual(replay, { acceptedThroughSeq: 2 });

  // A conflicting payload for an accepted seq is rejected.
  const conflict = await app.inject({
    method: 'POST',
    url: `/api/game/sessions/${session.sessionId}/actions`,
    headers: auth(account.token),
    payload: { actions: [{ seq: 1, tick: 10, kind: 'drop', payload: { xWorldPx: 1 } }] },
  });
  assert.equal(conflict.statusCode, 409, conflict.body);

  // A gap in the sequence is rejected.
  const gap = await app.inject({
    method: 'POST',
    url: `/api/game/sessions/${session.sessionId}/actions`,
    headers: auth(account.token),
    payload: { actions: makeActions(1, 4) },
  });
  assert.equal(gap.statusCode, 409, gap.body);

  // finish
  const finish = await app.inject({
    method: 'POST',
    url: `/api/game/sessions/${session.sessionId}/finish`,
    headers: auth(account.token),
    payload: { lastActionSeq: 2 },
  });
  assert.equal(finish.statusCode, 200, finish.body);
  const finished = json<ApiSuccess<FinishSessionDto>>(finish).data;
  assert.equal(finished.status, 'finished');
  assert.ok(finished.finishedAt);

  const finishAgain = await app.inject({
    method: 'POST',
    url: `/api/game/sessions/${session.sessionId}/finish`,
    headers: auth(account.token),
    payload: { lastActionSeq: 2 },
  });
  assert.equal(finishAgain.statusCode, 200);
  assert.equal(json<ApiSuccess<FinishSessionDto>>(finishAgain).data.finishedAt, finished.finishedAt);

  const activeAfter = await app.inject({
    method: 'GET',
    url: '/api/game/sessions/active',
    headers: auth(account.token),
  });
  assert.equal(json<ApiSuccess<ActiveSessionDto>>(activeAfter).data.session, null);

  const actionsAfterFinish = await app.inject({
    method: 'POST',
    url: `/api/game/sessions/${session.sessionId}/actions`,
    headers: auth(account.token),
    payload: { actions: makeActions(1, 3) },
  });
  assert.equal(actionsAfterFinish.statusCode, 409);

  // A second player cannot finish someone else's session.
  const other = await createAccount(app, 'sessions_other');
  const forbidden = await app.inject({
    method: 'POST',
    url: `/api/game/sessions/${session.sessionId}/finish`,
    headers: auth(other.token),
    payload: { lastActionSeq: 2 },
  });
  assert.equal(forbidden.statusCode, 403);
});

test('a rejected action batch leaves no partial actions behind', async (t) => {
  const { app } = await createTestContext();
  t.after(() => app.close());
  const account = await createAccount(app, 'atomic_batch');
  const session = await startSession(app, account.token);
  await sendActions(app, account.token, session.sessionId, makeActions(1));
  const failed = await app.inject({
    method: 'POST', url: `/api/game/sessions/${session.sessionId}/actions`,
    headers: auth(account.token),
    payload: { actions: [...makeActions(1, 2), ...makeActions(1, 4)] },
  });
  assert.equal(failed.statusCode, 409);
  const replacement = { ...makeActions(1, 2)[0]!, payload: { xWorldPx: 99 } };
  assert.equal((await sendActions(app, account.token, session.sessionId, [replacement])).acceptedThroughSeq, 2);
});

test('action ticks cannot go backwards, including across batches and retries', async (t) => {
  const { app } = await createTestContext();
  t.after(() => app.close());
  const account = await createAccount(app, 'action_ticks');
  const session = await startSession(app, account.token);
  const first = makeActions(2);
  await sendActions(app, account.token, session.sessionId, first);
  const request = { method: 'POST' as const, url: `/api/game/sessions/${session.sessionId}/actions`, headers: auth(account.token) };
  const backwards = await app.inject({ ...request, payload: { actions: [{ ...makeActions(1, 3)[0]!, tick: 19 }] } });
  assert.equal(backwards.statusCode, 409);
  const withinBatch = await app.inject({ ...request, payload: { actions: [{ ...makeActions(1, 3)[0]!, tick: 21 }, { ...makeActions(1, 4)[0]!, tick: 20 }] } });
  assert.equal(withinBatch.statusCode, 409);
  assert.equal((await sendActions(app, account.token, session.sessionId, [...first, { ...makeActions(1, 3)[0]!, tick: 20 }])).acceptedThroughSeq, 3);
});

test('rejects unknown rulesets and malformed action batches', async (t) => {
  const { app } = await createTestContext();
  t.after(() => app.close());
  const account = await createAccount(app, 'sessions_validation');

  const unknown = await app.inject({
    method: 'POST',
    url: '/api/game/sessions',
    headers: auth(account.token),
    payload: { rulesetId: 'nope' },
  });
  assert.equal(unknown.statusCode, 400);
  assert.equal(json<{ error: { code: string } }>(unknown).error.code, 'VALIDATION_ERROR');

  const session = await startSession(app, account.token);

  const unknownKind = await app.inject({
    method: 'POST',
    url: `/api/game/sessions/${session.sessionId}/actions`,
    headers: auth(account.token),
    payload: { actions: [{ seq: 1, tick: 10, kind: 'teleport', payload: {} }] },
  });
  assert.equal(unknownKind.statusCode, 400);

  const empty = await app.inject({
    method: 'POST',
    url: `/api/game/sessions/${session.sessionId}/actions`,
    headers: auth(account.token),
    payload: { actions: [] },
  });
  assert.equal(empty.statusCode, 400);

  const finishAhead = await app.inject({
    method: 'POST',
    url: `/api/game/sessions/${session.sessionId}/finish`,
    headers: auth(account.token),
    payload: { lastActionSeq: 5 },
  });
  assert.equal(finishAhead.statusCode, 409);
});

test('session DTO includes the pinned ruleset config', async (t) => {
  const { app } = await createTestContext();
  t.after(() => app.close());
  const account = await createAccount(app, 'sessions_config');
  const session = await startSession(app, account.token);
  const dto: SessionDto = session;
  assert.equal(dto.config.chunkHeightM, 100);
  assert.equal(dto.config.maxHeightM, 100_000);
  assert.deepEqual(dto.config.allowedActionKinds, [
    'spawn',
    'move',
    'rotate',
    'drop',
    'settle',
    'rebuild',
  ]);
});
