import {
  FakePhysicsPort,
  GameRules,
  type FakePhysicsOptions,
  type GameRulesOverrides,
} from '../src/game/index.js';

export function createRules(overrides: GameRulesOverrides = {}): GameRules {
  return new GameRules(overrides);
}

export function createFakePhysics(
  rules: GameRules,
  options: FakePhysicsOptions = {},
): FakePhysicsPort {
  return new FakePhysicsPort(rules, options);
}

export function tickFor(
  engine: { tick(deltaMs: number): void },
  totalMs: number,
  stepMs = 1000 / 60,
): void {
  let remaining = totalMs;
  while (remaining > 0) {
    const delta = Math.min(stepMs, remaining);
    engine.tick(delta);
    remaining -= delta;
  }
}
