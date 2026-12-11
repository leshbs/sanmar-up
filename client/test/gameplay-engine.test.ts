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

test('collapse moves the engine to rebuilding without lowering personal best', () => {
  const { engine, physics } = createEngine();
  engine.drop();
  tickFor(engine, 1_500);
  const bestBefore = engine.getView().localPersonalBestM;
  assert.ok(bestBefore > 0);

  const settled = physics
    .getBlocks()
    .find((block) => block.phase === 'settled');
  assert.ok(settled);
  physics.teleportBlock(settled.id, { xWorldPx: 60, topYWorldPx: 300 });

  engine.tick(16);
  assert.equal(engine.getView().state, 'rebuilding');
  assert.equal(engine.getView().currentHeightM, 0);
  assert.equal(engine.getView().localPersonalBestM, bestBefore);

  engine.rebuild();
  assert.equal(engine.getView().state, 'aiming');
  assert.equal(engine.getView().blockCount, 0);
  assert.ok(engine.getView().activeBlock);
  assert.equal(engine.getView().localPersonalBestM, bestBefore);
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

test('a stationary disconnected block times out instead of scoring', () => {
  const { engine, physics } = createEngine();
  engine.drop();
  physics.setManualContactEdges([]);
  tickFor(engine, 4_000);
  assert.equal(engine.getView().state, 'rebuilding');
  assert.equal(engine.getLastFailure(), 'SETTLE_TIMEOUT');
  assert.equal(engine.getView().currentHeightM, 0);
  assert.equal(engine.getView().localPersonalBestM, 0);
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
