import assert from 'node:assert/strict';
import test from 'node:test';
import type { ApiSuccess, Page, ScoreDto, SessionDto } from '@sanmar/shared';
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

test('repeating a create-session request with the same key replays the result', async (t) => {
  const { app } = await createTestContext();
  t.after(() => app.close());
  const account = await createAccount(app, 'idem_session');

  const request = {
    method: 'POST' as const,
    url: '/api/game/sessions',
    headers: { ...auth(account.token), 'idempotency-key': 'create-session-1' },
    payload: { rulesetId: 'standard' },
  };

  const first = await app.inject(request);
  assert.equal(first.statusCode, 201, first.body);
  const firstData = json<ApiSuccess<SessionDto>>(first).data;

  const replay = await app.inject(request);
  assert.equal(replay.statusCode, 201);
  assert.equal(json<ApiSuccess<SessionDto>>(replay).data.sessionId, firstData.sessionId);

  const differentBody = await app.inject({
    ...request,
    payload: { rulesetId: 'another-ruleset' },
  });
  assert.equal(differentBody.statusCode, 409, differentBody.body);
});

test('repeating a score submission with the same key does not duplicate records', async (t) => {
  const { app } = await createTestContext();
  t.after(() => app.close());
  const account = await createAccount(app, 'idem_score');
  const session = await startSession(app, account.token);
  await sendActions(app, account.token, session.sessionId, makeActions(5));

  const request = {
    method: 'POST' as const,
    url: '/api/scores',
    headers: { ...auth(account.token), 'idempotency-key': 'score-submit-1' },
    payload: {
      sessionId: session.sessionId,
      heightM: 120,
      achievedAtTick: 50,
      lastActionSeq: 5,
    },
  };

  const first = await app.inject(request);
  assert.equal(first.statusCode, 201, first.body);
  const firstScore = json<ApiSuccess<ScoreDto>>(first).data;

  const replay = await app.inject(request);
  assert.equal(replay.statusCode, 201);
  assert.equal(json<ApiSuccess<ScoreDto>>(replay).data.id, firstScore.id);

  const history = await app.inject({
    method: 'GET',
    url: '/api/scores',
    headers: auth(account.token),
  });
  assert.equal(json<ApiSuccess<Page<ScoreDto>>>(history).data.items.length, 1);
});

test('concurrent retries serialize and a conflicting body is rejected', async (t) => {
  const { app } = await createTestContext();
  t.after(() => app.close());
  const account = await createAccount(app, 'idem_concurrent');
  const session = await startSession(app, account.token);
  await sendActions(app, account.token, session.sessionId, makeActions(5));
  const request = {
    method: 'POST' as const,
    url: '/api/scores',
    headers: { ...auth(account.token), 'idempotency-key': 'concurrent-score' },
    payload: { sessionId: session.sessionId, heightM: 120, achievedAtTick: 50, lastActionSeq: 5 },
  };
  const [first, retry, conflict] = await Promise.all([
    app.inject(request), app.inject(request),
    app.inject({ ...request, payload: { ...request.payload, heightM: 121 } }),
  ]);
  assert.equal(first.statusCode, 201, first.body);
  assert.equal(retry.statusCode, 201, retry.body);
  assert.equal(json<ApiSuccess<ScoreDto>>(first).data.id, json<ApiSuccess<ScoreDto>>(retry).data.id);
  assert.equal(conflict.statusCode, 409, conflict.body);
  const history = await app.inject({ method: 'GET', url: '/api/scores', headers: auth(account.token) });
  assert.equal(json<ApiSuccess<Page<ScoreDto>>>(history).data.items.length, 1);
});

test('idempotent action submission replays without re-appending', async (t) => {
  const { app } = await createTestContext();
  t.after(() => app.close());
  const account = await createAccount(app, 'idem_actions');
  const session = await startSession(app, account.token);

  const request = {
    method: 'POST' as const,
    url: `/api/game/sessions/${session.sessionId}/actions`,
    headers: { ...auth(account.token), 'idempotency-key': 'actions-1' },
    payload: { actions: makeActions(3) },
  };

  const first = await app.inject(request);
  assert.equal(first.statusCode, 200, first.body);
  assert.equal(json<ApiSuccess<{ acceptedThroughSeq: number }>>(first).data.acceptedThroughSeq, 3);

  const replay = await app.inject(request);
  assert.equal(replay.statusCode, 200);
  assert.equal(
    json<ApiSuccess<{ acceptedThroughSeq: number }>>(replay).data.acceptedThroughSeq,
    3,
  );

  // A different key but the same actions is still deduplicated by seq.
  const secondKey = await app.inject({
    ...request,
    headers: { ...auth(account.token), 'idempotency-key': 'actions-2' },
  });
  assert.equal(json<ApiSuccess<{ acceptedThroughSeq: number }>>(secondKey).data.acceptedThroughSeq, 3);
});

test('idempotency keys are scoped per concrete resource, not shared across sessions', async (t) => {
  const { app } = await createTestContext();
  t.after(() => app.close());
  const account = await createAccount(app, 'idem_scope');

  const first = await startSession(app, account.token);
  const runOne = await app.inject({
    method: 'POST',
    url: `/api/game/sessions/${first.sessionId}/actions`,
    headers: { ...auth(account.token), 'idempotency-key': 'shared-key' },
    payload: { actions: makeActions(2) },
  });
  assert.equal(runOne.statusCode, 200);

  const finish = await app.inject({
    method: 'POST',
    url: `/api/game/sessions/${first.sessionId}/finish`,
    headers: auth(account.token),
    payload: { lastActionSeq: 2 },
  });
  assert.equal(finish.statusCode, 200);

  const second = await startSession(app, account.token);
  const runTwo = await app.inject({
    method: 'POST',
    url: `/api/game/sessions/${second.sessionId}/actions`,
    headers: { ...auth(account.token), 'idempotency-key': 'shared-key' },
    payload: { actions: makeActions(1) },
  });
  assert.equal(runTwo.statusCode, 200, runTwo.body);
  assert.equal(json<ApiSuccess<{ acceptedThroughSeq: number }>>(runTwo).data.acceptedThroughSeq, 1);
});
