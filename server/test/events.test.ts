import assert from 'node:assert/strict';
import test from 'node:test';
import {
  REWARD_KINDS,
  type ApiFailure,
  type ApiSuccess,
  type RewardDto,
  type RewardClaimDto,
} from '@sanmar/shared';
import { auth, createAccount, createTestContext, json } from './helpers.js';
import { EventService } from '../src/modules/events/service.js';
import { MemoryRewardStore } from '../src/store/memory-rewards.js';
import { FakeClock } from '../src/clock.js';

const START = new Date('2026-01-01T12:00:00.000Z');

test('gameplay events cannot use the standard or an unknown ruleset', () => {
  const event = { eventId: 'evt_test', slug: 'test', title: 'Test', kind: 'gameplay' as const, rulesetId: 'standard', startsAt: START, endsAt: new Date(START.getTime() + 1000), modifiers: [], rewards: [] };
  for (const rulesetId of ['standard', 'missing']) {
    assert.throws(() => new EventService(new MemoryRewardStore(), new FakeClock(START), [{ ...event, rulesetId }]), /separate ruleset/);
  }
});

type EventView = ApiSuccess<{ items: Array<Record<string, unknown>> }>;

async function events(app: Parameters<typeof createAccount>[0]): Promise<Array<Record<string, unknown>>> {
  const response = await app.inject({ method: 'GET', url: '/api/events' });
  assert.equal(response.statusCode, 200, response.body);
  return json<EventView>(response).data.items;
}

async function rewards(
  app: Parameters<typeof createAccount>[0],
  token: string,
) {
  const response = await app.inject({ method: 'GET', url: '/api/rewards', headers: auth(token) });
  assert.equal(response.statusCode, 200, response.body);
  return json<ApiSuccess<{ items: RewardDto[] }>>(response).data.items;
}

async function claim(
  app: Parameters<typeof createAccount>[0],
  token: string,
  rewardId: string,
) {
  return app.inject({
    method: 'POST',
    url: `/api/rewards/${rewardId}/claim`,
    headers: auth(token),
  });
}

test('the event catalog is public and only lists events that have not ended', async (t) => {
  const { app, clock } = await createTestContext();
  t.after(() => app.close());

  const items = await events(app);
  assert.ok(items.length >= 1);
  for (const item of items) {
    assert.match(String(item.eventId), /^evt_[a-z_]+$/);
    assert.equal(String(item.eventId), `evt_${String(item.slug)}`);
    assert.ok(['upcoming', 'active'].includes(String(item.state)));
    // Every event ships its own ruleset so gameplay variants stay comparable.
    assert.equal(typeof item.rulesetId, 'string');
    assert.ok(Array.isArray(item.rewards));
  }

  const abandoned = await app.inject({ method: 'GET', url: '/api/events/evt_tidak_ada' });
  assert.equal(abandoned.statusCode, 404, abandoned.body);

  clock.advanceHours(24 * 30);
  assert.deepEqual(await events(app), []);
});

test('rewards start locked, become claimable, and are single claim', async (t) => {
  const { app, clock } = await createTestContext();
  t.after(() => app.close());
  const player = await createAccount(app, 'evt_claim');

  const anonymous = await app.inject({ method: 'GET', url: '/api/rewards' });
  assert.equal(anonymous.statusCode, 401, anonymous.body);

  const before = await rewards(app, player.token);
  assert.ok(before.length >= 2);
  for (const reward of before) {
    assert.ok(REWARD_KINDS.includes(reward.kind));
    assert.equal(reward.claimedAt, null);
    // A reward scheduled for later (or from an upcoming event) is locked.
    const expected = reward.claimableAt !== null && reward.claimableAt <= clock.now().toISOString()
      ? 'claimable'
      : 'locked';
    assert.equal(reward.status, expected, reward.rewardId);
  }
  assert.ok(before.some((reward) => reward.status === 'locked'), 'expected a locked reward');

  // The first reward of the active event is claimable on day one.
  const claimable = before.find((reward) => reward.status === 'claimable')!;
  assert.ok(claimable, 'expected an immediately claimable reward');

  const response = await claim(app, player.token, claimable.rewardId);
  assert.equal(response.statusCode, 200, response.body);
  const claimed = json<ApiSuccess<RewardClaimDto>>(response).data;
  assert.equal(claimed.reward.status, 'claimed');
  assert.equal(claimed.reward.claimedAt, clock.now().toISOString());

  // Replaying the claim is idempotent, not a second grant.
  const replay = await claim(app, player.token, claimable.rewardId);
  assert.equal(replay.statusCode, 200, replay.body);
  assert.equal(json<ApiSuccess<RewardClaimDto>>(replay).data.reward.claimedAt, clock.now().toISOString());

  const after = await rewards(app, player.token);
  const stored = after.find((reward) => reward.rewardId === claimable.rewardId)!;
  assert.equal(stored.status, 'claimed');

  // Locked rewards cannot be claimed yet.
  const locked = after.find(
    (reward) =>
      reward.status === 'locked' &&
      reward.claimedAt === null &&
      (reward.claimableAt ?? '') > clock.now().toISOString(),
  )!;
  assert.ok(locked, 'expected a locked reward');
  const refused = await claim(app, player.token, locked.rewardId);
  assert.equal(refused.statusCode, 409, refused.body);
  assert.equal(json<ApiFailure>(refused).error.code, 'CONFLICT');

  // A day later the time-gated reward unlocks.
  clock.advanceHours(48);
  const unlocked = (await rewards(app, player.token)).find(
    (reward) => reward.rewardId === locked.rewardId,
  )!;
  assert.equal(unlocked.status, 'claimable');
  const now = await claim(app, player.token, locked.rewardId);
  assert.equal(now.statusCode, 200, now.body);
});

test('claims are per player and unknown rewards are 404', async (t) => {
  const { app } = await createTestContext();
  t.after(() => app.close());
  const first = await createAccount(app, 'evt_one');
  const second = await createAccount(app, 'evt_two');

  const reward = (await rewards(app, first.token)).find(
    (candidate) => candidate.status === 'claimable',
  )!;
  assert.equal((await claim(app, first.token, reward.rewardId)).statusCode, 200);

  // The other player still sees it as claimable and can claim it too.
  const otherView = (await rewards(app, second.token)).find(
    (candidate) => candidate.rewardId === reward.rewardId,
  )!;
  assert.equal(otherView.status, 'claimable');
  assert.equal((await claim(app, second.token, reward.rewardId)).statusCode, 200);

  const unknown = await claim(app, first.token, 'rwd_tidak_ada_x');
  assert.equal(unknown.statusCode, 404, unknown.body);

  const anonymous = await app.inject({
    method: 'POST',
    url: `/api/rewards/${reward.rewardId}/claim`,
  });
  assert.equal(anonymous.statusCode, 401, anonymous.body);
});

test('a power-up reward reports what it grants', async (t) => {
  // Accounts must be created without time travel; registering twice for the same
  // username is rejected, so the clock moves after the account exists.
  const { app, clock } = await createTestContext();
  t.after(() => app.close());
  const player = await createAccount(app, 'evt_puw');

  // Jump into the second event window (Quiz Festival).
  clock.set(new Date('2026-01-11T00:00:00.000Z'));
  const items = await rewards(app, player.token);
  const powerUp = items.find((reward) => reward.kind === 'powerup')!;
  assert.ok(powerUp, 'expected a power-up reward');
  assert.equal(powerUp.status, 'claimable');

  const response = await claim(app, player.token, powerUp.rewardId);
  assert.equal(response.statusCode, 200, response.body);
  const granted = json<ApiSuccess<RewardClaimDto>>(response).data;
  assert.equal(granted.reward.kind, 'powerup');
  assert.ok(granted.powerUp);
  assert.equal(granted.powerUp.kind, powerUp.powerUpKind);
  assert.equal(granted.powerUp.amount, powerUp.amount);

  const cosmetic = items.find((reward) => reward.kind !== 'powerup')!;
  const claim2 = await claim(app, player.token, cosmetic.rewardId);
  assert.equal(claim2.statusCode, 200, claim2.body);
  assert.equal(json<ApiSuccess<RewardClaimDto>>(claim2).data.powerUp, null);
});
