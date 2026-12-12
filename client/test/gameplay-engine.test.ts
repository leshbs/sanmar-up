import test from 'node:test';
import assert from 'node:assert/strict';
import { GameplayEngine } from '../src/game/index.js';
import { createFakePhysics, createRules, tickFor } from './helpers.js';

function createEngine(seed = 'engine-seed') {
  const rules = createRules();
  const physics = createFakePhysics(rules);
  const clock = { now: 1_000_000 };
  const engine = new GameplayEngine({
    physics,
    rules,
    seed,
    rulesetId: 'standard',
    rulesetVersion: '1.0.0',
    now: () => clock.now,
  });
  return { engine, physics, clock, rules };
}

test('engine starts in aiming with exactly one active block', () => {
  const { engine, physics } = createEngine();
  const view = engine.getView();
  assert.equal(view.state, 'aiming');
  assert.ok(view.activeBlock);
  assert.equal(view.activeBlock?.phase, 'aiming');
  assert.equal(view.blockCount, 0);
  assert.equal(physics.getBlocks().length, 1);
});

test('drop locks movement and rotation until the block settles', () => {
  const { engine } = createEngine();
  const drop = engine.drop();
  assert.equal(drop.ok, true);
  assert.equal(engine.getView().state, 'falling');

  assert.equal(engine.drop().ok, false);
  assert.equal(engine.moveTo(100).ok, false);
  assert.equal(engine.rotate().ok, false);
});

test('a landed block counts and the next block spawns only after settling', () => {
  const { engine, physics } = createEngine();
  assert.equal(engine.moveTo(210).ok, true);
  assert.equal(engine.rotate().ok, true);
  assert.equal(engine.drop().ok, true);

  tickFor(engine, 1_500);
  const view = engine.getView();
  assert.equal(view.state, 'aiming');
  assert.equal(view.blockCount, 1);
  assert.ok(view.currentHeightM > 0);
  assert.ok(view.activeBlock);
  assert.notEqual(view.activeBlock?.id, physics.getBlocks()[0]?.id);
  assert.equal(physics.getBlocks().length, 2);
});

test('pause stops simulation time and resume continues it', () => {
  const { engine, physics } = createEngine();
  tickFor(engine, 100);
  const before = physics.time;

  engine.pause();
  assert.equal(engine.getView().state, 'paused');
  tickFor(engine, 1_000);
  assert.equal(physics.time, before);

  engine.resume();
  tickFor(engine, 100);
  assert.ok(physics.time > before);
  assert.equal(engine.getView().state, 'aiming');
});

test('a complete collapse leaves the game playable without lowering personal best', () => {
  const { engine, physics } = createEngine();
  engine.drop();
  tickFor(engine, 1_500);
  const bestBefore = engine.getView().localPersonalBestM;
  const activeBefore = engine.getView().activeBlock?.id;
  assert.ok(bestBefore > 0);

  const settled = physics
    .getBlocks()
    .find((block) => block.phase === 'settled');
  assert.ok(settled);
  physics.teleportBlock(settled.id, { xWorldPx: 60, topYWorldPx: 300 });

  engine.tick(16);
  assert.equal(engine.getView().state, 'aiming');
  assert.equal(engine.getView().currentHeightM, 0);
  assert.equal(engine.getView().localPersonalBestM, bestBefore);
  assert.equal(engine.getView().blockCount, 0);
  assert.equal(engine.getView().activeBlock?.id, activeBefore);
  assert.equal(engine.getView().localPersonalBestM, bestBefore);
  assert.equal(engine.drop().ok, true);
});

test('partial collapse keeps the round active and preserves the best', () => {
  const { engine, physics } = createEngine();
  physics.addSettledBlock({ id: 'lower', type: 'O', xWorldPx: 200, topYWorldPx: 520 });
  physics.addSettledBlock({ id: 'upper', type: 'O', xWorldPx: 200, topYWorldPx: 400 });
  physics.setManualContactEdges([{ a: 'foundation', b: 'lower' }, { a: 'lower', b: 'upper' }]);
  engine.tick(16);
  const best = engine.getView().localPersonalBestM;
  physics.removeBlocks(['upper']);
  physics.setManualContactEdges([{ a: 'foundation', b: 'lower' }]);
  engine.tick(16);
  assert.equal(engine.getView().state, 'aiming');
  assert.ok(engine.getView().currentHeightM < best);
  assert.equal(engine.getView().localPersonalBestM, best);
});

test('a collapse during a drop does not remove the active block', () => {
  const { engine, physics } = createEngine();
  engine.drop();
  tickFor(engine, 1500);
  const best = engine.getView().localPersonalBestM;
  const old = physics.getBlocks().find(block => block.phase === 'settled');
  assert.ok(old);
  const active = engine.getView().activeBlock!.id;
  engine.drop();
  physics.removeBlocks([old.id]);
  engine.tick(16);
  assert.equal(engine.getView().currentHeightM, 0);
  assert.equal(engine.getView().state, 'falling');
  assert.equal(engine.getView().activeBlock?.id, active);
  assert.equal(engine.getView().localPersonalBestM, best);
  tickFor(engine, 1500);
  assert.equal(engine.getView().state, 'aiming');
  assert.ok(engine.getView().currentHeightM > 0);
});

test('snapshot revision advances when the height changes', () => {
  const { engine } = createEngine();
  const initialRevision = engine.getSnapshotInput().clientRevision;

  engine.drop();
  tickFor(engine, 1_500);
  const snapshot = engine.getSnapshotInput();
  assert.ok(snapshot.clientRevision > initialRevision);
  assert.ok(snapshot.currentHeightM > 0);
  assert.equal(snapshot.activeChunk?.chunkIndex, 0);
  assert.equal(snapshot.totalBlockCount, 1);
});

test('snapshot revision advances when blocks move without changing height', () => {
  const { engine, physics } = createEngine();
  engine.drop();
  tickFor(engine, 1_500);
  const before = engine.getSnapshotInput();
  const block = physics.getBlocks().find((item) => item.phase === 'settled');
  assert.ok(block);
  physics.teleportBlock(block.id, { xWorldPx: block.xWorldPx + 5 });
  engine.tick(16);
  const after = engine.getSnapshotInput();
  assert.equal(after.currentHeightM, before.currentHeightM);
  assert.ok(after.clientRevision > before.clientRevision);
  assert.notDeepEqual(after.activeChunk, before.activeChunk);
});

test('a disconnected block remains in physics after timeout while play continues', () => {
  const { engine, physics } = createEngine();
  const id = engine.getView().activeBlock!.id;
  engine.drop();
  physics.setManualContactEdges([]);
  tickFor(engine, 4_000);
  assert.equal(engine.getView().state, 'aiming');
  assert.notEqual(engine.getView().activeBlock?.id, id);
  assert.ok(physics.getBlock(id));
  assert.equal(engine.getLastFailure(), 'SETTLE_TIMEOUT');
  assert.equal(engine.getView().livesRemaining, 3);
  assert.equal(engine.getView().currentHeightM, 0);
  assert.equal(engine.getView().localPersonalBestM, 0);
});

test('timeout allows the stable tower to remain while the next block spawns', () => {
  const rules = createRules({ settleTimeoutMs: 1500, postSettleDelayMs: 2000 });
  const physics = createFakePhysics(rules);
  const engine = new GameplayEngine({ physics, rules, seed: 'timeout', rulesetId: 'standard', rulesetVersion: '1.0.0' });
  engine.drop();
  tickFor(engine, 1600);
  assert.equal(engine.getLastFailure(), 'SETTLE_TIMEOUT');
  assert.ok(engine.getView().currentHeightM > 0);
  assert.equal(engine.getView().localPersonalBestM, engine.getView().currentHeightM);
  assert.equal(engine.getView().state, 'aiming');
  assert.equal(engine.getView().blockCount, 1);
});

test('blocked spawn retries automatically without consuming extra block types', () => {
  const rules = createRules();
  const physics = createFakePhysics(rules);
  const create = physics.createAimingBlock.bind(physics);
  let blocked = true;
  physics.createAimingBlock = (...args) => blocked ? { ok: false, reason: 'OVERLAP' } : create(...args);
  const engine = new GameplayEngine({ physics, rules, seed: 'retry', rulesetId: 'standard', rulesetVersion: '1.0.0' });
  assert.equal(engine.getView().state, 'ready');
  const generatorState = engine.getGeneratorState();
  engine.tick(100);
  assert.deepEqual(engine.getGeneratorState(), generatorState);
  blocked = false;
  engine.tick(100);
  assert.equal(engine.getView().state, 'aiming');
  assert.deepEqual(engine.getGeneratorState(), generatorState);
});

test('a block below the fall boundary is removed and the next block spawns', () => {
  const { engine, physics } = createEngine();
  const id = engine.getView().activeBlock!.id;
  engine.drop();
  physics.teleportBlock(id, { xWorldPx: -200, topYWorldPx: 901, phase: 'falling' });
  engine.tick(1);
  assert.equal(engine.getLastFailure(), null);
  assert.equal(engine.getView().state, 'aiming');
  assert.equal(engine.getView().livesRemaining, 2);
  assert.notEqual(engine.getView().activeBlock?.id, id);
  assert.equal(physics.getBlock(id), undefined);
});

test('three lost blocks stop the simulation and restart resets lives', () => {
  const { engine, physics } = createEngine();
  assert.equal(engine.getView().livesRemaining, 3);
  for (let remaining = 2; remaining >= 0; remaining--) {
    const id = engine.getView().activeBlock!.id;
    assert.equal(engine.drop().ok, true);
    physics.teleportBlock(id, { xWorldPx: -200, topYWorldPx: 901, phase: 'falling' });
    engine.tick(1);
    assert.equal(engine.getView().livesRemaining, remaining);
  }
  assert.equal(engine.getView().state, 'gameover');
  const time = physics.time;
  engine.pause();
  engine.resume();
  engine.rebuild();
  tickFor(engine, 1000);
  assert.equal(physics.time, time);
  assert.equal(engine.getView().state, 'gameover');
  assert.equal(engine.drop().ok, false);
  engine.resetSession();
  assert.equal(engine.getView().livesRemaining, 3);
  assert.equal(engine.getView().state, 'aiming');
});

test('multiple departures in one tick count as one life', () => {
  const { engine, physics } = createEngine();
  physics.addSettledBlock({ id: 'lost-one', type: 'O', xWorldPx: -200, topYWorldPx: 901 });
  physics.addSettledBlock({ id: 'lost-two', type: 'O', xWorldPx: -200, topYWorldPx: 901 });
  engine.tick(1);
  assert.equal(engine.getView().livesRemaining, 2);
  engine.tick(1);
  assert.equal(engine.getView().livesRemaining, 2);
});

test('sideways motion and jitter above the world boundary do not cost a life', () => {
  const { engine, physics, rules } = createEngine();
  physics.addSettledBlock({ id: 'moving', type: 'O', xWorldPx: -200, topYWorldPx: rules.config.foundationTopY - 40 });
  engine.tick(1);
  assert.equal(engine.getView().livesRemaining, 3);
  assert.ok(physics.getBlock('moving'));
  physics.teleportBlock('moving', { topYWorldPx: rules.config.foundationTopY + 301, phase: 'falling' });
  engine.tick(1);
  assert.equal(engine.getView().livesRemaining, 2);
  assert.equal(physics.getBlock('moving'), undefined);
  engine.tick(1);
  assert.equal(engine.getView().livesRemaining, 2);
});

test('a missing physics object alone does not count as a fall', () => {
  const { engine, physics } = createEngine();
  engine.drop();
  physics.removeBlocks([engine.activeBlockIdValue!]);
  engine.tick(20);
  assert.equal(engine.getView().livesRemaining, 3);
});

test('spawn uses a connected moving tower peak rather than the camera or stable score', () => {
  const { engine, physics } = createEngine();
  physics.addSettledBlock({ id: 'moving-top', type: 'O', xWorldPx: 200, topYWorldPx: 100 });
  physics.setBlockPhase('moving-top', 'falling');
  physics.setManualContactEdges([{ a: 'foundation', b: 'moving-top' }]);
  engine.drop();
  tickFor(engine, 3100);
  assert.ok(engine.getView().activeBlock);
  assert.ok(engine.getView().activeBlock!.yWorldPx < 100 - engine.rules.config.spawnClearanceWorldPx);
});

test('quiz continuation restores one life while preserving the standing tower and best', () => {
  const { engine, physics } = createEngine();
  engine.drop();
  tickFor(engine, 1500);
  const original = engine.getView();
  assert.ok(original.currentHeightM > 0);
  assert.equal(engine.continueAfterQuiz(), false);
  for (let i = 0; i < 3; i++) {
    const id = engine.getView().activeBlock!.id;
    assert.equal(engine.drop().ok, true);
    physics.teleportBlock(id, { xWorldPx: -200, topYWorldPx: 901, phase: 'falling' });
    engine.tick(1);
  }
  assert.equal(engine.getView().state, 'gameover');
  // Simulates the caller receiving a validated success; the engine itself is
  // not a source of quiz authorization.
  const generatorBeforeContinue = engine.getGeneratorState();
  const physicsBeforeContinue = physics.getBlocks();
  assert.equal(engine.continueAfterQuiz(), true);
  assert.equal(engine.continueAfterQuiz(), false);
  assert.equal(engine.getView().livesRemaining, 1);
  assert.equal(engine.getView().currentHeightM, original.currentHeightM);
  assert.equal(engine.getView().localPersonalBestM, original.localPersonalBestM);
  assert.deepEqual(engine.getGeneratorState(), generatorBeforeContinue);
  assert.deepEqual(physics.getBlocks(), physicsBeforeContinue);
  engine.tick(1);
  assert.equal(engine.getView().state, 'aiming');
});

test('quiz continuation preserves an aiming block when a different block causes game over', () => {
  const { engine, physics } = createEngine();
  for (let i = 0; i < 3; i++) {
    physics.addSettledBlock({ id: `lost-${i}`, type: 'O', xWorldPx: -200, topYWorldPx: 901 });
    engine.tick(1);
  }
  const before = engine.getView().activeBlock;
  const generatorBefore = engine.getGeneratorState();
  assert.ok(before);
  assert.equal(engine.getView().state, 'gameover');
  assert.equal(engine.continueAfterQuiz(), true);
  assert.deepEqual(engine.getView().activeBlock, before);
  assert.deepEqual(engine.getGeneratorState(), generatorBefore);
  assert.equal(engine.getView().state, 'aiming');
});

test('losing a block outside the board preserves the existing tower and best', () => {
  const { engine, physics } = createEngine();
  engine.drop();
  tickFor(engine, 1500);
  const before = engine.getView();
  const id = before.activeBlock!.id;
  engine.drop();
  physics.teleportBlock(id, { xWorldPx: -200, topYWorldPx: 901, phase: 'falling' });
  engine.tick(1);
  assert.equal(engine.getView().state, 'aiming');
  assert.notEqual(engine.getView().activeBlock?.id, id);
  assert.equal(engine.getView().currentHeightM, before.currentHeightM);
  assert.equal(engine.getView().localPersonalBestM, before.localPersonalBestM);
  assert.equal(engine.getView().blockCount, before.blockCount);
  assert.equal(engine.drop().ok, true);
});

test('resetSession returns to a clean aiming state', () => {
  const { engine } = createEngine();
  engine.drop();
  tickFor(engine, 1_500);
  engine.resetSession();
  const view = engine.getView();
  assert.equal(view.state, 'aiming');
  assert.equal(view.currentHeightM, 0);
  assert.equal(view.blockCount, 0);
  assert.ok(view.activeBlock);
});

test('subscribe pushes the current view and can unsubscribe', () => {
  const { engine } = createEngine();
  const views: string[] = [];
  const unsubscribe = engine.subscribe((view) => views.push(view.state));
  assert.deepEqual(views, ['aiming']);
  engine.drop();
  assert.equal(views.at(-1), 'falling');
  unsubscribe();
  const countAfterUnsubscribe = views.length;
  engine.tick(16);
  assert.equal(views.length, countAfterUnsubscribe);
});
