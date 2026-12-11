import test from 'node:test';
import assert from 'node:assert/strict';
import type { ChallengeEffectDto } from '@sanmar/shared';
import { GameplayEngine } from '../src/game/index.js';
import { applyEffectInput, challengeEffectInput, powerUpEffectInput } from '../src/game/effects.js';
import { createFakePhysics, createRules, tickFor } from './helpers.js';

function createEngine() {
  const rules = createRules();
  const physics = createFakePhysics(rules);
  const clock = { now: Date.parse('2026-01-04T10:00:00.000Z') };
  const engine = new GameplayEngine({
    physics,
    rules,
    seed: 'effects-integration',
    rulesetId: 'standard',
    rulesetVersion: '1.0.0',
    now: () => clock.now,
  });
  return { engine, clock };
}

/** Shape of `Challenge.effect` before and after the target acknowledges. */
function challengeEffect(
  clock: { now: number },
  options: { effectId?: string; kind?: ChallengeEffectDto['kind']; magnitude?: number; durationMs?: number; resolved?: boolean } = {},
): ChallengeEffectDto {
  const resolved = options.resolved ?? true;
  return {
    effectId: options.effectId ?? 'eff_1',
    kind: options.kind ?? 'knockback',
    magnitude: options.magnitude ?? 1,
    durationMs: options.durationMs ?? 4_000,
    startsAt: resolved ? new Date(clock.now).toISOString() : null,
    expiresAt: resolved
      ? new Date(clock.now + (options.durationMs ?? 4_000)).toISOString()
      : null,
  };
}

test('a pending challenge yields no effect', () => {
  const { clock } = createEngine();
  assert.equal(challengeEffectInput(challengeEffect(clock, { resolved: false })), null);
});

/** A knockback needs a tower to push, the same setup D2's own tests use. */
test('an acknowledged challenge effect reaches gameplay through the port', () => {
  const { engine, clock } = createEngine();
  engine.drop();
  tickFor(engine, 1_500);
  const input = challengeEffectInput(challengeEffect(clock, { kind: 'knockback' }));
  assert.ok(input);
  const outcome = applyEffectInput((effect) => engine.applyAuthorizedEffect(effect), input);
  assert.equal(outcome, 'APPLIED');
  assert.equal(engine.hasEffect('knockback'), true);
});

test('the same challenge applied twice is recognised by its effectId', () => {
  const { engine, clock } = createEngine();
  const input = challengeEffectInput(challengeEffect(clock, { kind: 'gravity', magnitude: 0.5 }));
  assert.ok(input);
  const apply = (effect: Parameters<GameplayEngine['applyAuthorizedEffect']>[0]) =>
    engine.applyAuthorizedEffect(effect);
  assert.equal(applyEffectInput(apply, input), 'APPLIED');
  assert.equal(applyEffectInput(apply, input), 'ALREADY_APPLIED');
  assert.equal(engine.getEffectState().gravityMultiplier, 1.25);
});

test('challenge effects never change local or verified personal bests', () => {
  const { engine, clock } = createEngine();
  const before = engine.getView();
  const input = challengeEffectInput(challengeEffect(clock, { kind: 'stability' }));
  assert.ok(input);
  applyEffectInput((effect) => engine.applyAuthorizedEffect(effect), input);
  const after = engine.getView();
  assert.equal(after.localPersonalBestM, before.localPersonalBestM);
  assert.equal(after.verifiedPersonalBestM, before.verifiedPersonalBestM);
});

test('a power-up activation maps to an effect the engine accepts', () => {
  const { engine, clock } = createEngine();
  const input = powerUpEffectInput({
    activationId: 'pua_00000001',
    powerUp: {
      powerUpId: 'puw_slow_motion',
      kind: 'slow_motion',
      name: 'Gerak Lambat',
      description: 'contoh',
      category: 'assistance',
      durationMs: 4_000,
      cooldownMs: 150_000,
      usageLimit: 4,
    },
    startedAt: new Date(clock.now).toISOString(),
    expiresAt: new Date(clock.now + 4_000).toISOString(),
  });
  assert.equal(applyEffectInput((effect) => engine.applyAuthorizedEffect(effect), input), 'APPLIED');
  assert.ok(engine.getEffectState().simulationTimeScale < 1);
});

test('a power-up whose gameplay is not mapped is reported as unsupported', () => {
  const { engine, clock } = createEngine();
  assert.equal(engine.supportsEffectKind('magnet'), false);
  assert.equal(engine.supportsEffectKind('shield'), true);
  const input = powerUpEffectInput({
    activationId: 'pua_00000002',
    powerUp: {
      powerUpId: 'puw_magnet',
      kind: 'magnet',
      name: 'Magnet',
      description: 'contoh',
      category: 'assistance',
      durationMs: 6_000,
      cooldownMs: 90_000,
      usageLimit: 6,
    },
    startedAt: new Date(clock.now).toISOString(),
    expiresAt: new Date(clock.now + 6_000).toISOString(),
  });
  assert.equal(applyEffectInput((effect) => engine.applyAuthorizedEffect(effect), input), 'UNSUPPORTED');
});

test('an already expired challenge effect is refused', () => {
  const { engine, clock } = createEngine();
  const input = challengeEffectInput(
    challengeEffect(clock, { effectId: 'eff_old', expiresAt: undefined } as never),
  );
  assert.ok(input);
  const past = { ...input, expiresAt: new Date(clock.now - 1).toISOString() };
  assert.equal(applyEffectInput((effect) => engine.applyAuthorizedEffect(effect), past), 'EXPIRED');
});