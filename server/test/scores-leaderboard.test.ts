import assert from 'node:assert/strict';
import test from 'node:test';
import type {
  ApiSuccess,
  LeaderboardEntry,
  Page,
  PlayerProfileDto,
  ScoreDto,
} from '@sanmar/shared';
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

async function playerWithSession(
  app: Awaited<ReturnType<typeof createTestContext>>['app'],
  suffix: string,
  actionCount = 5,
) {
  const account = await createAccount(app, suffix);
  const session = await startSession(app, account.token);
  await sendActions(app, account.token, session.sessionId, makeActions(actionCount));
  return { account, session };
}

// Seed historical verified records only to exercise ranking independently of
// the submission endpoint, which cannot verify scores without a replay.
async function seedVerified(app: Awaited<ReturnType<typeof createTestContext>>['app'], token: string, sessionId: string, height: number, seq: number) {
  const score = await submitScore(app, token, sessionId, height, seq);
  assert.equal(score.status, 'pending');
  const session = await app.store.findSessionById(sessionId);
  assert.ok(session);
  await app.store.updateScore(score.id, { status: 'verified', verifiedAt: app.clock.now(), rejectionCode: null });
  await app.store.setVerifiedPersonalBest(session.userId, height);
  return { ...score, status: 'verified' as const };
}

test('plausible scores remain pending and never enter the leaderboard', async (t) => {
  const { app } = await createTestContext();
  t.after(() => app.close());
  const player = await playerWithSession(app, 'pending_score');
  const score = await submitScore(app, player.account.token, player.session.sessionId, 100, 5);
  assert.equal(score.status, 'pending');
  assert.equal(score.verifiedAt, null);
  const board = await app.inject({ method: 'GET', url: '/api/leaderboard/global', headers: auth(player.account.token) });
  assert.equal(json<ApiSuccess<Page<LeaderboardEntry>>>(board).data.items.length, 0);
  const profile = await app.inject({ method: 'GET', url: '/api/player/profile', headers: auth(player.account.token) });
  assert.equal(json<ApiSuccess<PlayerProfileDto>>(profile).data.verifiedPersonalBestM, null);
});

test('verified scores update profile best and rank by height then earliest time', async (t) => {
  const { app, clock } = await createTestContext();
  t.after(() => app.close());

  const a = await playerWithSession(app, 'lb_a');
  const b = await playerWithSession(app, 'lb_b');

  const aScore = await seedVerified(app, a.account.token, a.session.sessionId, 100, 5);
  assert.equal(aScore.status, 'verified');
  assert.equal(aScore.rejectionCode, null);

  // A is achieved first, which breaks the equal-height tie in A's favour.
  clock.advanceMs(1000);
  const bScore = await seedVerified(app, b.account.token, b.session.sessionId, 100, 5);
  assert.equal(bScore.status, 'verified');

  // Same height: the earlier achievedAt wins, so A is rank 1.
  let board = await app.inject({
    method: 'GET',
    url: '/api/leaderboard/global',
    headers: auth(a.account.token),
  });
  assert.equal(board.statusCode, 200);
  let page = json<ApiSuccess<Page<LeaderboardEntry>>>(board).data;
  assert.deepEqual(
    page.items.map((entry) => [entry.username, entry.rank, entry.scoreHeightM]),
    [
      ['user_lb_a', 1, 100],
      ['user_lb_b', 2, 100],
    ],
  );

  // B overtakes by height.
  await seedVerified(app, b.account.token, b.session.sessionId, 150, 5);
  board = await app.inject({
    method: 'GET',
    url: '/api/leaderboard/global',
    headers: auth(a.account.token),
  });
  page = json<ApiSuccess<Page<LeaderboardEntry>>>(board).data;
  assert.deepEqual(
    page.items.map((entry) => [entry.username, entry.rank, entry.scoreHeightM]),
    [
      ['user_lb_b', 1, 150],
      ['user_lb_a', 2, 100],
    ],
  );

  const profile = await app.inject({
    method: 'GET',
    url: '/api/player/profile',
    headers: auth(b.account.token),
  });
  assert.equal(json<ApiSuccess<PlayerProfileDto>>(profile).data.verifiedPersonalBestM, 150);

  const me = await app.inject({
    method: 'GET',
    url: '/api/leaderboard/me',
    headers: auth(a.account.token),
  });
  const myEntry = json<ApiSuccess<{ entry: LeaderboardEntry | null }>>(me).data.entry;
  assert.equal(myEntry?.rank, 2);
});

test('rolling 24h window expires the best score and falls back correctly', async (t) => {
  const { app, clock } = await createTestContext();
  t.after(() => app.close());
  const a = await playerWithSession(app, 'lb_rolling');

  await seedVerified(app, a.account.token, a.session.sessionId, 100, 5);

  clock.advanceHours(12);
  const best = await seedVerified(app, a.account.token, a.session.sessionId, 200, 5);
  assert.equal(best.status, 'verified');

  // 25h after the first score: the 100 has expired, the 200 is still inside 24h.
  clock.advanceHours(13);
  let board = await app.inject({
    method: 'GET',
    url: '/api/leaderboard/global?window=24h',
    headers: auth(a.account.token),
  });
  let page = json<ApiSuccess<Page<LeaderboardEntry>>>(board).data;
  assert.equal(page.items[0]?.scoreHeightM, 200);

  // 37h after the first score: both scores are outside the rolling window.
  clock.advanceHours(12);
  board = await app.inject({
    method: 'GET',
    url: '/api/leaderboard/global?window=24h',
    headers: auth(a.account.token),
  });
  page = json<ApiSuccess<Page<LeaderboardEntry>>>(board).data;
  assert.equal(page.items.length, 0);

  // All-time still shows the 200.
  board = await app.inject({
    method: 'GET',
    url: '/api/leaderboard/global?window=all_time',
    headers: auth(a.account.token),
  });
  page = json<ApiSuccess<Page<LeaderboardEntry>>>(board).data;
  assert.equal(page.items[0]?.scoreHeightM, 200);

  // A fresh score re-enters the 24h window.
  await seedVerified(app, a.account.token, a.session.sessionId, 50, 5);
  board = await app.inject({
    method: 'GET',
    url: '/api/leaderboard/global?window=24h',
    headers: auth(a.account.token),
  });
  page = json<ApiSuccess<Page<LeaderboardEntry>>>(board).data;
  assert.equal(page.items[0]?.scoreHeightM, 50);
});

test('obviously impossible scores are rejected and never reach the leaderboard', async (t) => {
  const { app } = await createTestContext();
  t.after(() => app.close());
  const a = await playerWithSession(app, 'lb_reject', 1);

  const rejected = await submitScore(app, a.account.token, a.session.sessionId, 1000, 1);
  assert.equal(rejected.status, 'rejected');
  assert.equal(rejected.rejectionCode, 'HEIGHT_GROWTH_IMPLAUSIBLE');

  const ahead = await submitScore(app, a.account.token, a.session.sessionId, 100, 5);
  assert.equal(ahead.status, 'rejected');
  assert.equal(ahead.rejectionCode, 'ACTION_SEQ_AHEAD');

  const board = await app.inject({
    method: 'GET',
    url: '/api/leaderboard/global',
    headers: auth(a.account.token),
  });
  assert.equal(json<ApiSuccess<Page<LeaderboardEntry>>>(board).data.items.length, 0);

  const profile = await app.inject({
    method: 'GET',
    url: '/api/player/profile',
    headers: auth(a.account.token),
  });
  assert.equal(json<ApiSuccess<PlayerProfileDto>>(profile).data.verifiedPersonalBestM, null);

  const detail = await app.inject({
    method: 'GET',
    url: `/api/scores/${rejected.id}`,
    headers: auth(a.account.token),
  });
  assert.equal(json<ApiSuccess<ScoreDto>>(detail).data.status, 'rejected');
});

test('score growth is bounded by its claimed action sequence', async (t) => {
  const { app } = await createTestContext();
  t.after(() => app.close());
  const player = await playerWithSession(app, 'score_claim_seq', 5);
  const rejected = await submitScore(app, player.account.token, player.session.sessionId, 1, 0);
  assert.equal(rejected.status, 'rejected');
  assert.equal(rejected.rejectionCode, 'HEIGHT_GROWTH_IMPLAUSIBLE');
  const board = await app.inject({ method: 'GET', url: '/api/leaderboard/global', headers: auth(player.account.token) });
  assert.equal(json<ApiSuccess<Page<LeaderboardEntry>>>(board).data.items.length, 0);
});

test('leaderboard pagination and own-rank lookup work', async (t) => {
  const { app } = await createTestContext();
  t.after(() => app.close());

  const players = [];
  for (const [suffix, height] of [
    ['page_a', 300],
    ['page_b', 200],
    ['page_c', 100],
  ] as const) {
    const player = await playerWithSession(app, suffix);
    await seedVerified(app, player.account.token, player.session.sessionId, height, 5);
    players.push(player);
  }

  const first = await app.inject({
    method: 'GET',
    url: '/api/leaderboard/global?limit=2',
    headers: auth(players[0]!.account.token),
  });
  const firstPage = json<ApiSuccess<Page<LeaderboardEntry>>>(first).data;
  assert.equal(firstPage.items.length, 2);
  assert.equal(firstPage.items[0]?.scoreHeightM, 300);
  assert.equal(firstPage.items[1]?.scoreHeightM, 200);
  assert.ok(firstPage.nextCursor);

  const second = await app.inject({
    method: 'GET',
    url: `/api/leaderboard/global?limit=2&cursor=${encodeURIComponent(firstPage.nextCursor!)}`,
    headers: auth(players[0]!.account.token),
  });
  const secondPage = json<ApiSuccess<Page<LeaderboardEntry>>>(second).data;
  assert.equal(secondPage.items.length, 1);
  assert.equal(secondPage.items[0]?.scoreHeightM, 100);
  assert.equal(secondPage.nextCursor, null);

  const me = await app.inject({
    method: 'GET',
    url: '/api/leaderboard/me',
    headers: auth(players[2]!.account.token),
  });
  assert.equal(json<ApiSuccess<{ entry: LeaderboardEntry | null }>>(me).data.entry?.rank, 3);
});

test('a player only sees their own score history and score detail', async (t) => {
  const { app } = await createTestContext();
  t.after(() => app.close());
  const a = await playerWithSession(app, 'score_owner');
  const b = await playerWithSession(app, 'score_other');

  const score = await submitScore(app, a.account.token, a.session.sessionId, 100, 5);

  const own = await app.inject({
    method: 'GET',
    url: '/api/scores',
    headers: auth(a.account.token),
  });
  assert.equal(json<ApiSuccess<Page<ScoreDto>>>(own).data.items.length, 1);

  const others = await app.inject({
    method: 'GET',
    url: '/api/scores',
    headers: auth(b.account.token),
  });
  assert.equal(json<ApiSuccess<Page<ScoreDto>>>(others).data.items.length, 0);

  const forbidden = await app.inject({
    method: 'GET',
    url: `/api/scores/${score.id}`,
    headers: auth(b.account.token),
  });
  assert.equal(forbidden.statusCode, 403);
});
