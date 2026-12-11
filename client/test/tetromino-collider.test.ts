import test from 'node:test';
import assert from 'node:assert/strict';
import { MatterPhysicsPort } from '../src/game/MatterPhysicsPort.js';
import { GameRules } from '../src/game/rules/GameRules.js';

test('an I block can occupy the empty part of an L bounding box', () => {
  const rules = new GameRules({ boardLeftWorldPx: 0, boardRightWorldPx: 300, foundationTopY: 570 });
  const physics = new MatterPhysicsPort(rules);
  const cell = rules.config.cellSizeWorldPx;
  assert.equal(physics.createAimingBlock('base', 'L', 150, 300).ok, true);
  assert.equal(physics.drop('base').ok, true);
  // I overlaps the L bounding box, but touches only the edge of its tall cell.
  assert.equal(physics.createAimingBlock('i', 'I', 150 + 1.5 * cell, 300 - cell / 2).ok, true);
  assert.deepEqual(physics.moveAimingBlock('i', 150 + 1.5 * cell - 1), { ok: false, reason: 'OVERLAP' });
});
