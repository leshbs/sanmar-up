import test from 'node:test';
import assert from 'node:assert/strict';
import type { ContactEdge, PhysicsBlock } from '@sanmar/shared';
import { ChunkManager, GameRules } from '../src/game/index.js';

function block(
  id: string,
  xWorldPx: number,
  topYWorldPx: number,
  overrides: Partial<PhysicsBlock> = {},
): PhysicsBlock {
  return {
    id,
    type: 'O',
    phase: 'settled',
    xWorldPx,
    yWorldPx: topYWorldPx + 40,
    rotationDeg: 0,
    topYWorldPx,
    linearSpeedWorldPxPerSec: 0,
    angularSpeedDegPerSec: 0,
    ...overrides,
  };
}

test('height is measured from foundation top and clamped at zero', () => {
  const rules = new GameRules();
  assert.equal(rules.heightMFromTopY(600), 0);
  assert.equal(rules.heightMFromTopY(550), 1);
  assert.equal(rules.heightMFromTopY(500), 2);
  assert.equal(rules.heightMFromTopY(700), 0);
  assert.equal(rules.topYFromHeightM(3), 450);
  assert.equal(rules.topYFromHeightM(-5), 600);
});

test('chunk index uses the contract boundary rule', () => {
  const chunks = new ChunkManager(new GameRules());

  assert.equal(chunks.getActiveChunkIndex(0), null);
  assert.equal(chunks.getActiveChunkIndex(0.1), 0);
  assert.equal(chunks.getActiveChunkIndex(99.999), 0);
  assert.equal(chunks.getActiveChunkIndex(100), 0);
  assert.equal(chunks.getActiveChunkIndex(100.0001), 1);
  assert.equal(chunks.getActiveChunkIndex(200), 1);
  assert.equal(chunks.getActiveChunkIndex(200.01), 2);
});

test('only settled, stable, in-bounds blocks connected to the foundation count', () => {
  const rules = new GameRules();
  const blocks = [
    block('a', 200, 560),
    block('b', 200, 480),
    block('detached', 80, 300),
    block('out-of-board', -100, 480),
    block('wobbly', 300, 520, { linearSpeedWorldPxPerSec: 99 }),
  ];
  const edges: ContactEdge[] = [
    { a: 'foundation', b: 'a' },
    { a: 'a', b: 'b' },
    { a: 'out-of-board', b: 'b' },
  ];

  const measurements = rules.computeTowerMeasurements(blocks, edges);
  assert.deepEqual(
    measurements.validBlocks.map((item) => item.id).sort(),
    ['a', 'b'],
  );
  assert.equal(measurements.currentHeightM, 2.4);
  assert.equal(measurements.highestTopYWorldPx, 480);
  assert.deepEqual([...measurements.detachedBlockIds].sort(), [
    'detached',
    'out-of-board',
    'wobbly',
  ]);
});

test('an unconnected tower has zero height', () => {
  const rules = new GameRules();
  const measurements = rules.computeTowerMeasurements(
    [block('a', 200, 560)],
    [],
  );
  assert.equal(measurements.currentHeightM, 0);
  assert.equal(measurements.highestTopYWorldPx, null);
  assert.equal(measurements.validBlocks.length, 0);
});

test('unstable or out-of-board contacts cannot bridge a valid structure', () => {
  const rules = new GameRules();
  const edges = [{ a: 'foundation', b: 'base' }, { a: 'base', b: 'bridge' }, { a: 'bridge', b: 'top' }];
  for (const bridge of [block('bridge', 200, 440, { phase: 'falling' }), block('bridge', -200, 440)]) {
    const result = rules.computeTowerMeasurements([block('base', 200, 520), bridge, block('top', 200, 360)], edges);
    assert.deepEqual(result.validBlocks.map(item => item.id), ['base']);
  }
});

test('collapse classification uses the configured drop', () => {
  const rules = new GameRules({ collapseDropM: 1.5 });
  assert.deepEqual(rules.classifyCollapse(10, 10), {
    collapsed: false,
    dropM: 0,
  });
  assert.deepEqual(rules.classifyCollapse(10, 9), {
    collapsed: false,
    dropM: 1,
  });
  assert.deepEqual(rules.classifyCollapse(10, 8), {
    collapsed: true,
    dropM: 2,
  });
  assert.deepEqual(rules.classifyCollapse(3, 0), {
    collapsed: true,
    dropM: 3,
  });
});

test('height plausibility follows the ruleset limit', () => {
  const rules = new GameRules({ maxHeightM: 50 });
  assert.equal(rules.isHeightPlausible(0), true);
  assert.equal(rules.isHeightPlausible(50), true);
  assert.equal(rules.isHeightPlausible(50.1), false);
  assert.equal(rules.isHeightPlausible(Number.NaN), false);
});

test('configuration is validated eagerly', () => {
  assert.throws(
    () => new GameRules({ boardLeftWorldPx: 100, boardRightWorldPx: 100 }),
    RangeError,
  );
  assert.throws(() => new GameRules({ worldPxPerMeter: 0 }), RangeError);
  assert.throws(
    () => new GameRules({ effect: { minDurationMs: 100, maxDurationMs: 50 } }),
    RangeError,
  );
});
