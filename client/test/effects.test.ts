import test from 'node:test';
import assert from 'node:assert/strict';
import { GameplayEngine } from '../src/game/index.js';
import { createFakePhysics, createRules, tickFor } from './helpers.js';

function createEngine() {
  const rules = createRules();
  const physics = createFakePhysics(rules);
  const clock = { now: 1_000_000 };
  const engine = new GameplayEngine({
    physics,
    rules,
    seed: 'effects-seed',
    rulesetId: 'standard',
    rulesetVersion: '1.0.0',
    now: () => clock.now,
  });
  return { engine, physics, clock, rules };
}

function effect(
  effectId: string,
  kind: string,
  clock: { now: number },
  options: { durationMs?: number; magnitude?: number; expiresInMs?: number } = {},
) {
  return {
    effectId,
    kind,
    parameters: { magnitude: options.magnitude ?? 1 },
    durationMs: options.durationMs ?? 3_000,
    expiresAt: new Date(
      clock.now + (options.expiresInMs ?? 3_000),
    ).toISOString(),
  };
}

test('authorized gravity effect is applied once and expires', () => {
  const { engine, clock } = createEngine();
  const applied = engine.applyAuthorizedEffect(
    effect('gravity-1', 'gravity', clock, { magnitude: 0.5 }),
  );
  assert.equal(applied, 'APPLIED');
  assert.equal(engine.getEffectState().gravityMultiplier, 1.25);

  assert.equal(
    engine.applyAuthorizedEffect(effect('gravity-1', 'gravity', clock)),
    'ALREADY_APPLIED',
  );

  clock.now += 3_001;
  const state = engine.getEffectState();
  assert.equal(state.active.length, 0);
  assert.equal(state.gravityMultiplier, 1);
});

test('D5 top-level magnitude is accepted', () => {
  const { engine, clock } = createEngine();
  assert.equal(
    engine.applyAuthorizedEffect({
      effectId: 'challenge-gravity',
      kind: 'gravity',
      magnitude: 0.4,
      durationMs: 3_000,
      expiresAt: new Date(clock.now + 3_000).toISOString(),
    }),
    'APPLIED',
  );
  assert.equal(engine.getEffectState().gravityMultiplier, 1.2);
});

test('expired and unsupported effects are rejected', () => {
  const { engine, clock } = createEngine();
  assert.equal(
    engine.applyAuthorizedEffect(
      effect('expired', 'gravity', clock, { expiresInMs: -1 }),
    ),
    'EXPIRED',
  );
  assert.equal(
    engine.applyAuthorizedEffect(effect('unknown', 'teleport', clock)),
    'UNSUPPORTED',
  );
});

test('an unsupported effect cannot evict an existing effect at capacity', () => {
  const rules = createRules({ effect: { maxActiveEffects: 1 } });
  const physics = createFakePhysics(rules);
  const clock = { now: 1_000_000 };
  const engine = new GameplayEngine({ physics, rules, seed: 'effects', rulesetId: 'standard', rulesetVersion: '1.0.0', now: () => clock.now });
  assert.equal(engine.applyAuthorizedEffect(effect('gravity', 'gravity', clock)), 'APPLIED');
  assert.equal(engine.applyAuthorizedEffect(effect('magnet', 'magnet', clock)), 'UNSUPPORTED');
  assert.equal(engine.getEffectState().gravityMultiplier, 1.5);
  assert.deepEqual(engine.getEffectState().active.map(item => item.effectId), ['gravity']);
});

test('effect duration is clamped by the ruleset and server expiry', () => {
  const { engine, clock, rules } = createEngine();
  engine.applyAuthorizedEffect(
    effect('short', 'gravity', clock, { durationMs: 10, expiresInMs: 60_000 }),
  );
  const active = engine.getEffectState().active[0];
  assert.ok(active);
  assert.equal(active.durationMs, rules.config.effect.minDurationMs);

  engine.applyAuthorizedEffect(
    effect('long', 'gravity', clock, { durationMs: 60_000, expiresInMs: 4_000 }),
  );
  const bounded = engine.getEffectState().active.find(
    (item) => item.effectId === 'long',
  );
  assert.ok(bounded);
  assert.equal(bounded.durationMs, 4_000);
});

test('stability challenge lowers stability while a stabilizer raises it', () => {
  const { engine, clock } = createEngine();
  assert.equal(
    engine.applyAuthorizedEffect(
      effect('stability-hit', 'stability', clock, { magnitude: 0.5 }),
    ),
    'APPLIED',
  );
  assert.equal(engine.getEffectState().stabilityMultiplier, 0.75);

  assert.equal(
    engine.applyAuthorizedEffect(
      effect('stabilizer', 'stabilizer', clock, { magnitude: 1 }),
    ),
    'APPLIED',
  );
  assert.equal(engine.getEffectState().stabilityMultiplier, 2);
  assert.deepEqual(
    engine.getEffectState().active.map((item) => item.effectId),
    ['stabilizer'],
  );
});

test('shield consumes a challenge effect and is reported once', () => {
  const { engine, clock } = createEngine();
  assert.equal(
    engine.applyAuthorizedEffect(
      effect('shield-1', 'shield', clock, { durationMs: 10_000, expiresInMs: 10_000 }),
    ),
    'APPLIED',
  );
  assert.equal(engine.hasEffect('shield'), true);

  assert.equal(
    engine.applyAuthorizedEffect(effect('wobble-1', 'wobble', clock)),
    'ALREADY_APPLIED',
  );
  assert.equal(engine.hasEffect('shield'), false);
});

test('effects never change the personal best', () => {
  const { engine, clock } = createEngine();
  engine.drop();
  tickFor(engine, 1_500);
  const bestBefore = engine.getView().localPersonalBestM;
  assert.ok(bestBefore > 0);

  assert.equal(
    engine.applyAuthorizedEffect(
      effect('slow-1', 'slow_motion', clock, { magnitude: 1 }),
    ),
    'APPLIED',
  );
  assert.equal(engine.getView().localPersonalBestM, bestBefore);
});

test('knockback requires a valid tower and applies an impulse', () => {
  const { engine, physics, clock } = createEngine();
  engine.drop();
  tickFor(engine, 1_500);
  const bestBefore = engine.getView().localPersonalBestM;

  const result = engine.applyAuthorizedEffect(
    effect('knock-1', 'knockback', clock, { magnitude: 1 }),
  );
  assert.equal(result, 'APPLIED');
  assert.equal(engine.getView().localPersonalBestM, bestBefore);

  const moving = physics
    .getBlocks()
    .filter((block) => block.phase === 'falling');
  assert.ok(moving.length > 0);
});

test('challenge effects do not lower the personal best after collapse', () => {
  const { engine, physics, clock } = createEngine();
  engine.drop();
  tickFor(engine, 1_500);
  const bestBefore = engine.getView().localPersonalBestM;

  engine.applyAuthorizedEffect(
    effect('knock-2', 'knockback', clock, { magnitude: 1 }),
  );
  const settled = physics.getBlocks().find((block) => block.phase === 'settled');
  if (settled) {
    physics.teleportBlock(settled.id, { xWorldPx: 60, topYWorldPx: 300 });
  }
  tickFor(engine, 500);
  assert.equal(engine.getView().localPersonalBestM, bestBefore);
});
