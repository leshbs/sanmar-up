import test from 'node:test';
import assert from 'node:assert/strict';
import { getShapeWorldSize, type BlockType } from '@sanmar/shared';
import { MatterPhysicsPort } from '../src/game/MatterPhysicsPort.js';
import { GameRules } from '../src/game/rules/GameRules.js';
import { GameplayEngine } from '../src/game/GameplayEngine.js';

const rules = () => new GameRules({ boardLeftWorldPx: 0, boardRightWorldPx: 300, foundationTopY: 570 });
const tick = (p: MatterPhysicsPort, n = 180) => { for (let i = 0; i < n; i++) p.step(1000 / 60); };

test('a vertical I block settles upright on a level foundation and on a block', () => {
  for (const support of [false, true]) {
    const p = new MatterPhysicsPort(rules());
    if (support) {
      assert.equal(p.createAimingBlock('base', 'O', 150, 300).ok, true);
      p.drop('base'); tick(p, 240);
    }
    assert.equal(p.createAimingBlock('upright', 'I', 150, 200).ok, true);
    assert.equal(p.rotateClockwise90('upright').ok, true);
    p.drop('upright'); tick(p, 360);
    const block = p.getBlocks().find(b => b.id === 'upright');
    assert.ok(block);
    assert.equal(block.phase, 'settled');
    assert.ok(Math.abs(block.rotationDeg - 90) < 8, `rotation ${block.rotationDeg}`);
    assert.ok(p.getContactEdges().some(e => [e.a, e.b].includes('upright') && [e.a, e.b].includes(support ? 'base' : 'foundation')));
  }
});

test('a badly overhanging vertical block still falls under gravity', () => {
  const p = new MatterPhysicsPort(rules());
  p.createAimingBlock('base', 'O', 150, 300); p.drop('base'); tick(p, 240);
  assert.equal(p.createAimingBlock('overhang', 'I', 205, 200).ok, true);
  assert.equal(p.rotateClockwise90('overhang').ok, true);
  p.drop('overhang'); tick(p, 480);
  const block = p.getBlocks().find(b => b.id === 'overhang');
  assert.ok(!block || Math.abs(block.rotationDeg - 90) > 15 || block.xWorldPx > 210);
});

test('gameplay counts an upright I landing and spawns the next block', () => {
  const r = rules(), p = new MatterPhysicsPort(r);
  const game = new GameplayEngine({ physics: p, rules: r, seed: 'sanmar-up', rulesetId: 'standard', rulesetVersion: '1.0.0' });
  assert.equal(game.getView().activeBlock?.type, 'I');
  assert.equal(game.rotate().ok, true);
  assert.equal(game.drop().ok, true);
  for (let i = 0; i < 240; i++) game.tick(1000 / 60);
  assert.equal(game.getView().state, 'aiming');
  assert.equal(game.getView().blockCount, 1);
  assert.ok(game.getView().currentHeightM > 3);
});

test('all seven shapes retain render anchor and expected collider top through rotations', () => {
  for (const type of ['I', 'O', 'T', 'L', 'J', 'S', 'Z'] as BlockType[]) {
    const r = rules(), p = new MatterPhysicsPort(r);
    assert.equal(p.createAimingBlock(type, type, 150, 200).ok, true);
    for (let rotation = 0; rotation < 360; rotation += 90) {
      const b = p.getBlocks()[0]!;
      assert.ok(Math.abs(b.xWorldPx - 150) < 1e-6 && Math.abs(b.yWorldPx - 200) < 1e-6);
      assert.ok(Math.abs(b.rotationDeg - rotation) < 1e-6);
      assert.ok(Math.abs(b.topYWorldPx - (200 - getShapeWorldSize(type, rotation, r.config.cellSizeWorldPx).heightWorldPx / 2)) < 1e-6);
      assert.equal(p.rotateClockwise90(type).ok, true);
    }
  }
});

test('placement, rotation, overlap and double drop obey contract', () => {
  const p = new MatterPhysicsPort(rules());
  assert.equal(p.createAimingBlock('base', 'O', 150, 200).ok, true);
  assert.equal(p.drop('base').ok, true);
  assert.deepEqual(p.drop('base'), { ok: false, reason: 'INVALID_STATE' });
  tick(p);
  assert.equal(p.createAimingBlock('next', 'I', 150, 440).ok, true);
  const before = p.getBlocks().find(b => b.id === 'next')!;
  assert.deepEqual(p.rotateClockwise90('next'), { ok: false, reason: 'OVERLAP' });
  assert.deepEqual(p.getBlocks().find(b => b.id === 'next'), before);
  assert.deepEqual(p.moveAimingBlock('next', 0), { ok: false, reason: 'OUT_OF_BOUNDS' });
});

test('foundation and block contacts settle and reset clears them', () => {
  const p = new MatterPhysicsPort(rules());
  assert.equal(p.createAimingBlock('a', 'O', 150, 300).ok, true); p.drop('a'); tick(p);
  assert.equal(p.getBlocks()[0]?.phase, 'settled');
  assert.ok(p.getContactEdges().some(e => [e.a,e.b].includes('foundation')));
  assert.equal(p.createAimingBlock('b', 'O', 150, 300).ok, true); p.drop('b'); tick(p);
  assert.equal(p.getBlocks().find(b => b.id === 'b')?.phase, 'settled');
  assert.ok(p.getContactEdges().some(e => [e.a,e.b].includes('a') && [e.a,e.b].includes('b')));
  p.reset(); assert.deepEqual(p.getBlocks(), []); assert.deepEqual(p.getContactEdges(), []);
});

test('a centered stack remains connected and stable over time', () => {
  const p = new MatterPhysicsPort(rules());
  for (const id of ['one', 'two', 'three']) {
    assert.equal(p.createAimingBlock(id, 'O', 150, 100).ok, true);
    p.drop(id);
    tick(p, 240);
  }
  const before = p.getBlocks();
  tick(p, 600);
  const after = p.getBlocks();
  assert.equal(after.length, 3);
  for (const block of after) {
    assert.equal(block.phase, 'settled');
    assert.ok(Math.abs(block.xWorldPx - before.find(item => item.id === block.id)!.xWorldPx) < 5);
  }
  const edges = p.getContactEdges();
  assert.ok(edges.some(e => [e.a, e.b].includes('foundation')));
  assert.ok(edges.some(e => [e.a, e.b].includes('one') && [e.a, e.b].includes('two')));
  assert.ok(edges.some(e => [e.a, e.b].includes('two') && [e.a, e.b].includes('three')));
});

test('real physics drives gameplay to a scored landing using only D2 tick', () => {
  const r = rules(), p = new MatterPhysicsPort(r);
  const game = new GameplayEngine({ physics: p, rules: r, seed: 'physics-demo', rulesetId: 'standard', rulesetVersion: '1.0.0' });
  assert.equal(game.drop().ok, true);
  for (let i = 0; i < 240; i++) game.tick(1000 / 60);
  assert.equal(game.getView().state, 'aiming');
  assert.equal(game.getView().blockCount, 1);
  assert.ok(game.getView().currentHeightM > 0);
});


test('rotation at board edge is rejected without changing anchor', () => {
  const p = new MatterPhysicsPort(rules());
  assert.equal(p.createAimingBlock('i', 'I', 80, 200).ok, true);
  assert.equal(p.rotateClockwise90('i').ok, true);
  assert.equal(p.moveAimingBlock('i', 20).ok, true);
  const before = p.getBlocks()[0];
  assert.deepEqual(p.rotateClockwise90('i'), { ok: false, reason: 'OUT_OF_BOUNDS' });
  assert.deepEqual(p.getBlocks()[0], before);
});

test('impulse can move a block off the foundation and out of the world', () => {
  const p = new MatterPhysicsPort(rules());
  p.createAimingBlock('a', 'O', 150, 300); p.drop('a'); tick(p);
  assert.equal(p.applyImpulseToBlocks(['a'], { xWorldPxPerSec: 2500, yWorldPxPerSec: -100 }).ok, true);
  tick(p, 300);
  assert.ok(p.getBlocks()[0]!.topYWorldPx > rules().config.foundationTopY + 300);
});

test('same fixed-step inputs reproduce the same snapshots', () => {
  const run = () => {
    const p = new MatterPhysicsPort(rules());
    p.createAimingBlock('a', 'T', 150, 250); p.rotateClockwise90('a'); p.drop('a'); tick(p, 150);
    return { blocks: p.getBlocks(), contacts: p.getContactEdges() };
  };
  assert.deepEqual(run(), run());
});

test('Matter complete collapse continues play, preserves best and returns the camera', () => {
  const r = rules(), p = new MatterPhysicsPort(r);
  const game = new GameplayEngine({ physics: p, rules: r, seed: 'physics-demo', rulesetId: 'standard', rulesetVersion: '1.0.0', verifiedPersonalBestM: 9 });
  game.drop();
  for (let i = 0; i < 240; i++) game.tick(1000 / 60);
  const before = game.getView();
  const settled = p.getBlocks().find(b => b.phase === 'settled');
  assert.ok(settled);
  assert.ok(before.localPersonalBestM > 0);
  assert.equal(p.applyImpulseToBlocks([settled.id], { xWorldPxPerSec: 2500, yWorldPxPerSec: -100 }).ok, true);
  const activeId = before.activeBlock?.id;
  for (let i = 0; i < 20 && game.getView().currentHeightM > 0; i++) game.tick(1000 / 60);
  assert.equal(game.getView().state, 'aiming');
  assert.equal(game.getView().currentHeightM, 0);
  assert.equal(game.getView().localPersonalBestM, before.localPersonalBestM);
  assert.equal(game.getView().verifiedPersonalBestM, 9);
  for (let i = 0; i < 120; i++) game.tick(1000 / 60);
  assert.equal(game.getView().state, 'aiming');
  assert.equal(game.getView().blockCount, 0);
  assert.equal(game.getView().activeBlock?.id, activeId);
  assert.equal(game.getView().localPersonalBestM, before.localPersonalBestM);
  assert.equal(game.getView().verifiedPersonalBestM, 9);
  assert.ok(Math.abs(game.getCameraViewport().topYWorldPx - (r.config.foundationTopY - game.camera.config.shoulderSpaceWorldPx)) <= game.camera.config.deadZoneWorldPx);
  assert.equal(game.drop().ok, true);
});

test('Matter timeout leaves the falling block in the world and continues play', () => {
  const r = new GameRules({ boardLeftWorldPx: 0, boardRightWorldPx: 300, foundationTopY: 570, settleTimeoutMs: 100 });
  const p = new MatterPhysicsPort(r);
  const game = new GameplayEngine({ physics: p, rules: r, seed: 'timeout', rulesetId: 'standard', rulesetVersion: '1.0.0', verifiedPersonalBestM: 9 });
  const first = game.getView().activeBlock!.id;
  game.drop();
  for (let i = 0; i < 7; i++) game.tick(1000 / 60);
  assert.equal(game.getView().state, 'aiming');
  assert.equal(game.getLastFailure(), 'SETTLE_TIMEOUT');
  assert.equal(game.getView().localPersonalBestM, 0);
  assert.equal(game.getView().verifiedPersonalBestM, 9);
  assert.ok(p.getBlocks().some(block => block.id === first));
  assert.notEqual(game.getView().activeBlock?.id, first);
});

test('resetting a Matter round removes old bodies and restores camera and lives', () => {
  const r = rules(), p = new MatterPhysicsPort(r);
  const game = new GameplayEngine({ physics: p, rules: r, seed: 'restart', rulesetId: 'standard', rulesetVersion: '1.0.0' });
  game.drop();
  for (let i = 0; i < 200; i++) game.tick(1000 / 60);
  const before = p.getBlocks().map(block => block.id);
  const best = game.getView().localPersonalBestM;
  game.resetSession();
  const after = p.getBlocks();
  assert.equal(after.length, 1);
  assert.equal(after[0]!.phase, 'aiming');
  assert.ok(!before.includes(after[0]!.id));
  assert.equal(game.getView().currentHeightM, 0);
  assert.equal(game.getView().localPersonalBestM, best);
  assert.equal(game.getView().livesRemaining, 3);
  assert.equal(game.getCameraViewport().topYWorldPx, r.config.foundationTopY - game.camera.config.shoulderSpaceWorldPx);
});

test('D2 alone advances Matter at fixed intervals and pause never steps it', () => {
  const ruleset = rules();
  const physics = new MatterPhysicsPort(ruleset);
  const game = new GameplayEngine({ physics, rules: ruleset, seed: 'fixed-tick', rulesetId: 'standard', rulesetVersion: '1.0.0' });
  const steps: number[] = [];
  const original = physics.step.bind(physics);
  physics.step = (ms: number) => { steps.push(ms); original(ms); };
  game.drop();
  game.tick(ruleset.config.fixedStepMs / 2);
  assert.equal(steps.length, 0);
  game.tick(ruleset.config.fixedStepMs / 2);
  assert.deepEqual(steps, [ruleset.config.fixedStepMs]);
  const beforePause = physics.getBlocks();
  game.pause();
  game.tick(1000);
  assert.equal(steps.length, 1);
  assert.deepEqual(physics.getBlocks(), beforePause);
  game.resume();
  game.tick(ruleset.config.fixedStepMs);
  assert.deepEqual(steps, [ruleset.config.fixedStepMs, ruleset.config.fixedStepMs]);
});

test('Matter partial collapse retains only stable foundation-connected blocks', () => {
  const r = new GameRules({ boardLeftWorldPx: 0, boardRightWorldPx: 400, foundationTopY: 570 });
  const p = new MatterPhysicsPort(r);
  for (const [id, x] of [['left', 80], ['right', 320], ['upper', 80]] as const) {
    assert.equal(p.createAimingBlock(id, 'O', x, 200).ok, true);
    assert.equal(p.drop(id).ok, true);
    tick(p, 240);
  }
  const game = new GameplayEngine({ physics: p, rules: r, seed: 'partial', rulesetId: 'standard', rulesetVersion: '1.0.0', verifiedPersonalBestM: 20 });
  game.tick(1000 / 60);
  assert.equal(game.getView().blockCount, 3);
  const best = game.getView().localPersonalBestM;
  assert.equal(p.applyImpulseToBlocks(['upper'], { xWorldPxPerSec: -900, yWorldPxPerSec: -100 }).ok, true);
  for (let i = 0; i < 180; i++) game.tick(1000 / 60);
  const view = game.getView();
  assert.equal(view.state, 'aiming');
  assert.ok(view.currentHeightM > 0 && view.currentHeightM < best);
  assert.equal(view.localPersonalBestM, best);
  assert.equal(view.verifiedPersonalBestM, 20);
  assert.ok(game.tower.validBlockIds.has('right'));
  assert.ok(!game.tower.validBlockIds.has('upper'));
  assert.ok(p.getContactEdges().some(e => [e.a, e.b].includes('foundation') && [e.a, e.b].includes('right')));
});

test('Matter respects a 400 px board and foundation at both edges', () => {
  const r = new GameRules({ boardLeftWorldPx: 0, boardRightWorldPx: 400, foundationTopY: 570 });
  assert.equal(r.config.cellSizeWorldPx, 40);
  for (const x of [40, 360]) {
    const p = new MatterPhysicsPort(r);
    assert.equal(p.createAimingBlock('edge', 'O', x, 250).ok, true);
    assert.equal(p.moveAimingBlock('edge', x === 40 ? 39 : 361).ok, false);
    p.drop('edge'); tick(p, 240);
    const b = p.getBlocks()[0]!;
    assert.equal(b.phase, 'settled');
    assert.ok(Math.abs(b.topYWorldPx + 80 - r.config.foundationTopY) < 1);
    assert.ok(p.getContactEdges().some(e => [e.a, e.b].includes('foundation')));
  }
});

test('Matter uses the default three-second timeout without awarding a best', () => {
  const r = new GameRules({ boardLeftWorldPx: 0, boardRightWorldPx: 400, foundationTopY: 570 });
  const p = new MatterPhysicsPort(r);
  p.setGravityMultiplier(0.001);
  const game = new GameplayEngine({ physics: p, rules: r, seed: 'timeout-three', rulesetId: 'standard', rulesetVersion: '1.0.0', verifiedPersonalBestM: 9 });
  game.drop();
  for (let i = 0; i < 179; i++) game.tick(1000 / 60);
  assert.notEqual(game.getView().state, 'rebuilding');
  for (let i = 0; i < 3; i++) game.tick(1000 / 60);
  assert.equal(game.getView().state, 'aiming');
  assert.equal(game.getLastFailure(), 'SETTLE_TIMEOUT');
  assert.equal(game.getView().localPersonalBestM, 0);
  assert.equal(game.getView().verifiedPersonalBestM, 9);
});

test('Matter counts an ejected block only after it falls below the boundary', () => {
  const r = new GameRules({ boardLeftWorldPx: 0, boardRightWorldPx: 400, foundationTopY: 570 });
  const p = new MatterPhysicsPort(r);
  const game = new GameplayEngine({ physics: p, rules: r, seed: 'ejection', rulesetId: 'standard', rulesetVersion: '1.0.0' });
  const id = game.getView().activeBlock!.id;
  game.drop();
  assert.equal(p.applyImpulseToBlocks([id], { xWorldPxPerSec: 1500, yWorldPxPerSec: -100 }).ok, true);
  for (let i = 0; i < 120 && game.getView().activeBlock?.id === id; i++) game.tick(1000 / 60);
  assert.equal(game.getLastFailure(), null);
  assert.equal(game.getView().state, 'aiming');
  assert.notEqual(game.getView().activeBlock?.id, id);
  assert.ok(!p.getBlocks().some(block => block.id === id));
  for (let i = 0; i < 31; i++) game.tick(1000 / 60);
  assert.equal(game.getDepartingBlocks().length, 0);
});

test('Matter keeps a sideways block alive until it crosses the lower world boundary', () => {
  const r = new GameRules({ boardLeftWorldPx: 0, boardRightWorldPx: 400, foundationTopY: 570 });
  const p = new MatterPhysicsPort(r);
  const game = new GameplayEngine({ physics: p, rules: r, seed: 'edge', rulesetId: 'standard', rulesetVersion: '1.0.0' });
  const id = game.getView().activeBlock!.id;
  game.drop();
  p.applyImpulseToBlocks([id], { xWorldPxPerSec: 1500, yWorldPxPerSec: -100 });
  for (let i = 0; i < 180 && (p.getBlocks().find(b => b.id === id)?.xWorldPx ?? 0) < 500; i++) game.tick(1000 / 60);
  assert.ok(p.getBlocks().some(b => b.id === id));
  assert.equal(game.getView().livesRemaining, 3);
  for (let i = 0; i < 300 && game.getView().livesRemaining === 3; i++) game.tick(1000 / 60);
  assert.equal(game.getView().livesRemaining, 2);
  assert.ok(!p.getBlocks().some(b => b.id === id));
});
