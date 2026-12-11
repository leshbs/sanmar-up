import assert from 'node:assert/strict';
import test from 'node:test';
import {
  POWER_UP_CATEGORIES,
  POWER_UP_KINDS,
  type ApiFailure,
  type ApiSuccess,
  type InventoryItemDto,
  type PowerUpDto,
  type ActivePowerUpDto, type PowerUpActivationDto, type PowerUpInventoryDto,
} from '@sanmar/shared';
import { MemoryPowerUpStore } from '../src/store/memory-powerups.js';
import { POWER_UP_CATALOG } from '../src/modules/powerups/bank.js';
import { auth, createAccount, createTestContext, json } from './helpers.js';

async function catalog(app: Parameters<typeof createAccount>[0]): Promise<PowerUpDto[]> {
  const response = await app.inject({ method: 'GET', url: '/api/powerups' });
  assert.equal(response.statusCode, 200, response.body);
  return json<ApiSuccess<{ items: PowerUpDto[] }>>(response).data.items;
}

async function inventory(
  app: Parameters<typeof createAccount>[0],
  token: string,
): Promise<PowerUpInventoryDto> {
  const response = await app.inject({
    method: 'GET',
    url: '/api/powerups/me/inventory',
    headers: auth(token),
  });
  assert.equal(response.statusCode, 200, response.body);
  return json<ApiSuccess<PowerUpInventoryDto>>(response).data;
}

async function activate(
  app: Parameters<typeof createAccount>[0],
  token: string,
  powerUpId: string,
) {
  return app.inject({
    method: 'POST',
    url: `/api/powerups/${powerUpId}/activate`,
    headers: auth(token),
  });
}

test('the power-up catalog is public and matches the shared contract', async (t) => {
  const { app } = await createTestContext();
  t.after(() => app.close());

  const items = await catalog(app);
  assert.ok(items.length >= 9);
  assert.equal(new Set(items.map((item) => item.kind)).size, POWER_UP_KINDS.length);
  for (const item of items) {
    assert.match(item.powerUpId, /^puw_[a-z_]+$/);
    assert.ok(POWER_UP_KINDS.includes(item.kind));
    assert.ok(POWER_UP_CATEGORIES.includes(item.category));
    assert.ok(item.durationMs > 0);
    assert.ok(item.cooldownMs > 0);
    assert.ok(item.usageLimit > 0);
    assert.equal(item.description.length > 0, true);
  }

  const one = await app.inject({ method: 'GET', url: `/api/powerups/${items[0]!.powerUpId}` });
  assert.equal(one.statusCode, 200, one.body);
  assert.deepEqual(json<ApiSuccess<PowerUpDto>>(one).data, items[0]);

  const unknown = await app.inject({ method: 'GET', url: '/api/powerups/puw_nope' });
  assert.equal(unknown.statusCode, 404, unknown.body);
  assert.equal(json<ApiFailure>(unknown).error.code, 'NOT_FOUND');
});

test('inventory needs auth and starts with every power-up usable', async (t) => {
  const { app } = await createTestContext();
  t.after(() => app.close());
  const player = await createAccount(app, 'puw_inv');

  const anonymous = await app.inject({ method: 'GET', url: '/api/powerups/me/inventory' });
  assert.equal(anonymous.statusCode, 401, anonymous.body);

  const state = await inventory(app, player.token);
  assert.equal(state.active, null);
  const items = await catalog(app);
  assert.equal(state.items.length, items.length);
  for (const item of state.items) {
    const entry = items.find((candidate) => candidate.powerUpId === item.powerUpId);
    assert.ok(entry, `unknown power-up ${item.powerUpId}`);
    assert.equal(item.kind, entry.kind);
    assert.equal(item.usesRemaining, entry.usageLimit);
    assert.equal(item.quantity, entry.usageLimit);
    assert.equal(item.cooldownEndsAt, null);
  }
});

test('activating a power-up starts the cooldown and blocks a second one', async (t) => {
  const { app, clock } = await createTestContext();
  t.after(() => app.close());
  const player = await createAccount(app, 'puw_act');

  const response = await activate(app, player.token, 'puw_shield');
  assert.equal(response.statusCode, 201, response.body);
  const activation = json<ApiSuccess<PowerUpActivationDto>>(response).data;
  assert.equal(activation.powerUp.powerUpId, 'puw_shield');
  assert.equal(activation.startedAt, clock.now().toISOString());
  assert.equal(
    activation.expiresAt,
    new Date(clock.now().getTime() + activation.powerUp.durationMs).toISOString(),
  );
  assert.equal(
    activation.inventory.usesRemaining,
    activation.powerUp.usageLimit - 1,
  );
  assert.equal(
    activation.inventory.cooldownEndsAt,
    new Date(clock.now().getTime() + activation.powerUp.cooldownMs).toISOString(),
  );

  const state = await inventory(app, player.token);
  const active = state.active as ActivePowerUpDto | null;
  assert.equal(active?.powerUpId, 'puw_shield');
  assert.equal(active?.activationId, activation.activationId);

  // A different power-up is refused while one is still running.
  const second = await activate(app, player.token, 'puw_magnet');
  assert.equal(second.statusCode, 409, second.body);
  const conflict = json<ApiFailure>(second);
  assert.equal(conflict.error.code, 'CONFLICT');
  assert.deepEqual(conflict.error.details, {
    activePowerUpId: 'puw_shield',
    retryAfterMs: activation.powerUp.durationMs,
  });

  // ... and refused again right after it ends, because of the cooldown.
  clock.advanceMs(activation.powerUp.durationMs + 1);
  assert.equal((await inventory(app, player.token)).active, null);
  const cooling = await activate(app, player.token, 'puw_shield');
  assert.equal(cooling.statusCode, 409, cooling.body);
  const cooldown = json<ApiFailure>(cooling);
  assert.equal(cooldown.error.code, 'CONFLICT');
  assert.equal(
    (cooldown.error.details as { retryAfterMs: number }).retryAfterMs,
    activation.powerUp.cooldownMs - activation.powerUp.durationMs - 1,
  );

  clock.advanceMs(activation.powerUp.cooldownMs);
  const allowed = await activate(app, player.token, 'puw_shield');
  assert.equal(allowed.statusCode, 201, allowed.body);
});

test('activation retries with the same key return the same activation', async (t) => {
  const { app } = await createTestContext();
  t.after(() => app.close());
  const player = await createAccount(app, 'puw_retry');
  const request = () => app.inject({
    method: 'POST', url: '/api/powerups/puw_slow_motion/activate',
    headers: { ...auth(player.token), 'idempotency-key': 'activation-retry' },
  });
  const [first, retry] = await Promise.all([request(), request()]);
  assert.equal(first.statusCode, 201, first.body);
  assert.equal(retry.statusCode, 201, retry.body);
  const a = json<ApiSuccess<PowerUpActivationDto>>(first).data;
  const b = json<ApiSuccess<PowerUpActivationDto>>(retry).data;
  assert.deepEqual(a, b);
  const state = await inventory(app, player.token);
  assert.equal(state.active?.activationId, a.activationId);
  assert.equal(state.items.find(item => item.powerUpId === a.powerUp.powerUpId)?.usesRemaining, a.powerUp.usageLimit - 1);
});

test('the daily usage limit is enforced per power-up', async (t) => {
  const { app, clock } = await createTestContext();
  t.after(() => app.close());
  const player = await createAccount(app, 'puw_limit');
  const items = await catalog(app);
  const shield = items.find((item) => item.powerUpId === 'puw_shield')!;

  for (let use = 0; use < shield.usageLimit; use += 1) {
    const response = await activate(app, player.token, shield.powerUpId);
    assert.equal(response.statusCode, 201, `use ${use}: ${response.body}`);
    clock.advanceMs(shield.durationMs);
    clock.advanceMs(shield.cooldownMs);
  }

  const blocked = await activate(app, player.token, shield.powerUpId);
  assert.equal(blocked.statusCode, 429, blocked.body);
  const limited = json<ApiFailure>(blocked);
  assert.equal(limited.error.code, 'RATE_LIMITED');
  assert.equal(
    (limited.error.details as { usageLimit: number }).usageLimit,
    shield.usageLimit,
  );

  // Another power-up is unaffected: the limit is per power-up, not global.
  const other = await activate(app, player.token, 'puw_preview');
  assert.equal(other.statusCode, 201, other.body);

  // A day later the window has rolled over.
  clock.advanceHours(25);
  const refreshed = await activate(app, player.token, shield.powerUpId);
  assert.equal(refreshed.statusCode, 201, refreshed.body);
});

test('unknown power-ups are 404 and activation needs auth', async (t) => {
  const { app } = await createTestContext();
  t.after(() => app.close());
  const player = await createAccount(app, 'puw_404');

  const anonymous = await app.inject({
    method: 'POST',
    url: '/api/powerups/puw_magnet/activate',
  });
  assert.equal(anonymous.statusCode, 401, anonymous.body);

  const unknown = await activate(app, player.token, 'puw_does_not_exist');
  assert.equal(unknown.statusCode, 404, unknown.body);
  assert.equal(json<ApiFailure>(unknown).error.code, 'NOT_FOUND');

  // Nothing was consumed by the failed attempts.
  const state = await inventory(app, player.token);
  assert.equal(state.active, null);
  const magnet = state.items.find((item: InventoryItemDto) => item.powerUpId === 'puw_magnet');
  assert.equal(magnet?.cooldownEndsAt, null);
});

test('concurrent activations for one player allow only one active power-up', async () => {
  const store = new MemoryPowerUpStore(POWER_UP_CATALOG);
  const now = new Date('2026-01-01T00:00:00Z');
  const [first, second] = await Promise.all(POWER_UP_CATALOG.slice(0, 2).map((powerUp) =>
    store.activatePowerUp({ userId: 'player', powerUp, now, usageWindowStart: new Date(now.getTime() - 86_400_000) })));
  assert.equal([first, second].filter(Boolean).length, 1);
  assert.ok(await store.findActiveActivation('player', now));
});
