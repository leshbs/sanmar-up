import assert from 'node:assert/strict';
import test from 'node:test';
import type { ApiSuccess, TowerSnapshot } from '@sanmar/shared';
import {
  auth,
  createAccount,
  createTestContext,
  json,
  makeActions,
  sendActions,
  startSession,
} from './helpers.js';

const baseSnapshot = {
  rulesetId: 'standard',
  rulesetVersion: '1.0.0',
  currentHeightM: 150,
  totalBlockCount: 10,
  clientRevision: 1,
  activeChunk: {
    chunkIndex: 1,
    startHeightM: 100,
    endHeightM: 200,
    blocks: [
      {
        id: 'blk_1',
        type: 'I',
        xWorldPx: 12,
        yFromChunkBottomWorldPx: 40,
        rotationDeg: 0,
      },
    ],
  },
};

test('tower snapshot stores the active chunk and bumps the server revision', async (t) => {
  const { app } = await createTestContext();
  t.after(() => app.close());
  const owner = await createAccount(app, 'tower_owner');
  const session = await startSession(app, owner.token);

  const put = await app.inject({
    method: 'PUT',
    url: `/api/game/sessions/${session.sessionId}/tower`,
    headers: auth(owner.token),
    payload: baseSnapshot,
  });
  assert.equal(put.statusCode, 200, put.body);
  const first = json<ApiSuccess<{ revision: number; updatedAt: string }>>(put).data;
  assert.equal(first.revision, 1);

  const viewer = await createAccount(app, 'tower_viewer');
  const get = await app.inject({
    method: 'GET',
    url: `/api/player/${owner.userId}/tower`,
    headers: auth(viewer.token),
  });
  assert.equal(get.statusCode, 200);
  const snapshot = json<ApiSuccess<{ snapshot: TowerSnapshot | null }>>(get).data.snapshot;
  assert.equal(snapshot?.revision, 1);
  assert.equal(snapshot?.activeChunk?.chunkIndex, 1);
  assert.equal(snapshot?.activeChunk?.blocks[0]?.type, 'I');

  const stale = await app.inject({
    method: 'PUT',
    url: `/api/game/sessions/${session.sessionId}/tower`,
    headers: auth(owner.token),
    payload: baseSnapshot,
  });
  assert.equal(stale.statusCode, 409, stale.body);

  const next = await app.inject({
    method: 'PUT',
    url: `/api/game/sessions/${session.sessionId}/tower`,
    headers: auth(owner.token),
    payload: { ...baseSnapshot, clientRevision: 2, currentHeightM: 160 },
  });
  assert.equal(next.statusCode, 200, next.body);
  assert.equal(json<ApiSuccess<{ revision: number }>>(next).data.revision, 2);

  const unknown = await app.inject({
    method: 'GET',
    url: '/api/player/usr_missing/tower',
    headers: auth(viewer.token),
  });
  assert.equal(json<ApiSuccess<{ snapshot: TowerSnapshot | null }>>(unknown).data.snapshot, null);
});

test('tower snapshot rejects invalid chunk geometry and non-owners', async (t) => {
  const { app } = await createTestContext();
  t.after(() => app.close());
  const owner = await createAccount(app, 'tower_rules');
  const session = await startSession(app, owner.token);
  const other = await createAccount(app, 'tower_intruder');

  const wrongChunk = await app.inject({
    method: 'PUT',
    url: `/api/game/sessions/${session.sessionId}/tower`,
    headers: auth(owner.token),
    payload: { ...baseSnapshot, activeChunk: { ...baseSnapshot.activeChunk, chunkIndex: 0 } },
  });
  assert.equal(wrongChunk.statusCode, 400, wrongChunk.body);

  const wrongRuleset = await app.inject({
    method: 'PUT',
    url: `/api/game/sessions/${session.sessionId}/tower`,
    headers: auth(owner.token),
    payload: { ...baseSnapshot, rulesetVersion: '9.9.9' },
  });
  assert.equal(wrongRuleset.statusCode, 409);

  const badRotation = await app.inject({
    method: 'PUT',
    url: `/api/game/sessions/${session.sessionId}/tower`,
    headers: auth(owner.token),
    payload: {
      ...baseSnapshot,
      activeChunk: {
        ...baseSnapshot.activeChunk,
        blocks: [{ ...baseSnapshot.activeChunk.blocks[0], rotationDeg: 360 }],
      },
    },
  });
  assert.equal(badRotation.statusCode, 400);

  const notOwner = await app.inject({
    method: 'PUT',
    url: `/api/game/sessions/${session.sessionId}/tower`,
    headers: auth(other.token),
    payload: baseSnapshot,
  });
  assert.equal(notOwner.statusCode, 403);
});

test('tower snapshot is rejected after the session finishes', async (t) => {
  const { app } = await createTestContext();
  t.after(() => app.close());
  const owner = await createAccount(app, 'tower_finished');
  const session = await startSession(app, owner.token);
  await sendActions(app, owner.token, session.sessionId, makeActions(3));

  const finish = await app.inject({
    method: 'POST',
    url: `/api/game/sessions/${session.sessionId}/finish`,
    headers: auth(owner.token),
    payload: { lastActionSeq: 3 },
  });
  assert.equal(finish.statusCode, 200);

  const put = await app.inject({
    method: 'PUT',
    url: `/api/game/sessions/${session.sessionId}/tower`,
    headers: auth(owner.token),
    payload: baseSnapshot,
  });
  assert.equal(put.statusCode, 409);
});

test('a zero-height snapshot requires a null active chunk', async (t) => {
  const { app } = await createTestContext();
  t.after(() => app.close());
  const owner = await createAccount(app, 'tower_zero');
  const session = await startSession(app, owner.token);

  const withChunk = await app.inject({
    method: 'PUT',
    url: `/api/game/sessions/${session.sessionId}/tower`,
    headers: auth(owner.token),
    payload: {
      ...baseSnapshot,
      currentHeightM: 0,
      totalBlockCount: 0,
      activeChunk: { chunkIndex: 0, startHeightM: 0, endHeightM: 100, blocks: [] },
    },
  });
  assert.equal(withChunk.statusCode, 400);

  const nullChunk = await app.inject({
    method: 'PUT',
    url: `/api/game/sessions/${session.sessionId}/tower`,
    headers: auth(owner.token),
    payload: {
      rulesetId: 'standard',
      rulesetVersion: '1.0.0',
      currentHeightM: 0,
      totalBlockCount: 0,
      clientRevision: 1,
      activeChunk: null,
    },
  });
  assert.equal(nullChunk.statusCode, 200, nullChunk.body);
});
