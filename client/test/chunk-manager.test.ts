import test from 'node:test';
import assert from 'node:assert/strict';
import { getShapeWorldSize, type PhysicsBlock } from '@sanmar/shared';
import { ChunkManager, GameRules } from '../src/game/index.js';

function block(
  id: string,
  topYWorldPx: number,
  type: PhysicsBlock['type'] = 'O',
): PhysicsBlock {
  const halfHeight =
    getShapeWorldSize(type, 0, 40).heightWorldPx / 2;
  return {
    id,
    type,
    phase: 'settled',
    xWorldPx: 200,
    yWorldPx: topYWorldPx + halfHeight,
    rotationDeg: 0,
    topYWorldPx,
    linearSpeedWorldPxPerSec: 0,
    angularSpeedDegPerSec: 0,
  };
}

test('chunk size is configurable through the ruleset', () => {
  const chunks = new ChunkManager(new GameRules({ chunkHeightM: 10 }));
  assert.equal(chunks.chunkHeightM, 10);
  assert.equal(chunks.getActiveChunkIndex(9.99), 0);
  assert.equal(chunks.getActiveChunkIndex(10), 0);
  assert.equal(chunks.getActiveChunkIndex(10.01), 1);
  assert.equal(chunks.getActiveChunkIndex(100), 9);
});

test('world bounds convert virtual metres to foundation-relative pixels', () => {
  const chunks = new ChunkManager(new GameRules());
  const bounds = chunks.getChunkWorldBounds(0);
  assert.equal(bounds.startHeightM, 0);
  assert.equal(bounds.endHeightM, 100);
  assert.equal(bounds.bottomYWorldPx, 600);
  assert.equal(bounds.topYWorldPx, -4400);

  const second = chunks.getChunkWorldBounds(1);
  assert.equal(second.bottomYWorldPx, -4400);
  assert.equal(second.topYWorldPx, -9400);
});

test('active chunk contains only blocks intersecting the highest chunk', () => {
  const chunks = new ChunkManager(new GameRules());
  const blocks = [
    block('foundation-block', 560),
    block('chunk-0', -1000),
    block('boundary', -4400),
    block('chunk-1-high', -7000, 'I'),
    block('chunk-2', -11000),
  ];

  const chunk = chunks.buildActiveChunk(150, blocks);
  assert.ok(chunk);
  assert.equal(chunk.chunkIndex, 1);
  assert.deepEqual(
    chunk.blocks.map((item) => item.id).sort(),
    ['boundary', 'chunk-1-high'],
  );
  assert.equal(new Set(chunk.blocks.map((item) => item.id)).size, chunk.blocks.length);
});

test('chunk coordinates are positive-up from the chunk bottom', () => {
  const chunks = new ChunkManager(new GameRules());
  const chunk = chunks.buildActiveChunk(150, [block('high', -7000, 'I')]);
  assert.ok(chunk);
  const entry = chunk.blocks[0];
  assert.ok(entry);
  assert.equal(entry.xWorldPx, 200);
  assert.equal(entry.yFromChunkBottomWorldPx, 2580);
  assert.equal(entry.rotationDeg, 0);
});

test('height zero produces a null active chunk', () => {
  const chunks = new ChunkManager(new GameRules());
  assert.equal(chunks.buildActiveChunk(0, [block('base', 560)]), null);
});

test('chunk transitions report up, down and rebuilding', () => {
  const chunks = new ChunkManager(new GameRules());
  assert.equal(chunks.getTransition(0, 50), 'up');
  assert.equal(chunks.getTransition(50, 150), 'up');
  assert.equal(chunks.getTransition(150, 50), 'down');
  assert.equal(chunks.getTransition(150, 0), 'rebuilding');
  assert.equal(chunks.getTransition(0, 0), 'none');
  assert.equal(chunks.getTransition(50, 50), 'none');
});

test('snapshot input validates against the shared contract', () => {
  const chunks = new ChunkManager(new GameRules());
  const snapshot = chunks.buildSnapshotInput({
    rulesetId: 'standard',
    rulesetVersion: '1.0.0',
    currentHeightM: 150,
    totalBlockCount: 12,
    clientRevision: 7,
    validBlocks: [block('high', -7000, 'I')],
  });

  assert.equal(snapshot.clientRevision, 7);
  assert.equal(snapshot.totalBlockCount, 12);
  assert.equal(snapshot.activeChunk?.chunkIndex, 1);
  assert.deepEqual(chunks.validateSnapshot(snapshot), { ok: true });
});

test('rotation degrees are normalised into [0, 360)', () => {
  const chunks = new ChunkManager(new GameRules());
  const weird = block('high', -7000, 'I');
  weird.rotationDeg = 450;
  const chunk = chunks.buildActiveChunk(150, [weird]);
  assert.ok(chunk);
  assert.equal(chunk.blocks[0]?.rotationDeg, 90);
});
