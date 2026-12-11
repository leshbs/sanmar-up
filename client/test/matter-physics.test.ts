import test from 'node:test';
import assert from 'node:assert/strict';
import { getShapeWorldSize, type BlockType } from '@sanmar/shared';
import { MatterPhysicsPort } from '../src/game/MatterPhysicsPort.js';
import { GameRules } from '../src/game/rules/GameRules.js';
import { GameplayEngine } from '../src/game/GameplayEngine.js';

const rules = () => new GameRules({ boardLeftWorldPx: 0, boardRightWorldPx: 300, foundationTopY: 570 });
const tick = (p: MatterPhysicsPort, n = 180) => { for (let i = 0; i < n; i++) p.step(1000 / 60); };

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
  assert.equal(p.applyImpulseToBlocks(['a'], { xWorldPxPerSec: 1000, yWorldPxPerSec: -100 }).ok, true);
  tick(p, 300);
  assert.equal(p.getBlocks().length, 0);
});

test('same fixed-step inputs reproduce the same snapshots', () => {
  const run = () => {
    const p = new MatterPhysicsPort(rules());
    p.createAimingBlock('a', 'T', 150, 250); p.rotateClockwise90('a'); p.drop('a'); tick(p, 150);
    return { blocks: p.getBlocks(), contacts: p.getContactEdges() };
  };
  assert.deepEqual(run(), run());
});
