import test from 'node:test';
import assert from 'node:assert/strict';
import type { ContactEdge, PhysicsBlock } from '@sanmar/shared';
import { GameRules, Tower } from '../src/game/index.js';

function block(
  id: string,
  topYWorldPx: number,
  overrides: Partial<PhysicsBlock> = {},
): PhysicsBlock {
  return {
    id,
    type: 'O',
    phase: 'settled',
    xWorldPx: 200,
    yWorldPx: topYWorldPx + 40,
    rotationDeg: 0,
    topYWorldPx,
    linearSpeedWorldPxPerSec: 0,
    angularSpeedDegPerSec: 0,
    ...overrides,
  };
}

const floorContact: ContactEdge = { a: 'foundation', b: 'base' };

test('tower height uses the highest valid collider top', () => {
  const tower = new Tower(new GameRules());
  const update = tower.update(
    [block('base', 560), block('top', 480)],
    [
      floorContact,
      { a: 'base', b: 'top' },
    ],
  );

  assert.equal(update.currentHeightM, 2.4);
  assert.equal(tower.currentHeightM, 2.4);
  assert.equal(tower.blockCount, 2);
  assert.equal(tower.getPlacementTopYWorldPx(), 480);
  assert.equal(update.collapsed, false);
});

test('tower reports collapse when a valid structure disappears', () => {
  const tower = new Tower(new GameRules());
  tower.update([block('base', 560)], [floorContact]);
  assert.equal(tower.currentHeightM, 0.8);

  const update = tower.update([block('base', 560)], []);
  assert.equal(update.currentHeightM, 0);
  assert.equal(update.previousHeightM, 0.8);
  assert.equal(update.collapsed, true);
  assert.equal(update.dropM, 0.8);
  assert.equal(tower.hasValidStructure, false);
  assert.equal(tower.getPlacementTopYWorldPx(), 600);
});

test('detached blocks are listed for rebuild without counting', () => {
  const tower = new Tower(new GameRules());
  const update = tower.update(
    [
      block('base', 560),
      block('loose', 300),
    ],
    [floorContact],
  );

  assert.equal(update.currentHeightM, 0.8);
  assert.deepEqual([...tower.detachedBlockIds], ['loose']);
});

test('resetStructure clears measurements but not the rules', () => {
  const tower = new Tower(new GameRules());
  tower.update([block('base', 560)], [floorContact]);
  tower.resetStructure();
  assert.equal(tower.currentHeightM, 0);
  assert.equal(tower.highestTopYWorldPx, null);
  assert.equal(tower.blockCount, 0);
  assert.equal(tower.getPlacementTopYWorldPx(), 600);
});
