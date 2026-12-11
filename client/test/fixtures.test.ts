import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { BlockType } from '@sanmar/shared';
import {
  ALL_BLOCK_TYPES,
  BlockGenerator,
  ChunkManager,
  GameRules,
} from '../src/game/index.js';

const fixturesDir = resolve(
  dirname(fileURLToPath(import.meta.url)),
  '../../shared/fixtures',
);

function readFixture<T>(name: string): T {
  return JSON.parse(readFileSync(resolve(fixturesDir, name), 'utf8')) as T;
}

test('shared tower snapshot fixture satisfies the active-chunk contract', () => {
  const input = readFixture<Parameters<ChunkManager['validateSnapshot']>[0]>(
    'tower-snapshot.example.json',
  );
  const chunks = new ChunkManager(new GameRules());
  assert.deepEqual(chunks.validateSnapshot(input), { ok: true });
});

test('rebuild snapshot fixture is valid with a null active chunk', () => {
  const input = readFixture<Parameters<ChunkManager['validateSnapshot']>[0]>(
    'tower-snapshot.rebuild.json',
  );
  const chunks = new ChunkManager(new GameRules());
  assert.equal(input.activeChunk, null);
  assert.deepEqual(chunks.validateSnapshot(input), { ok: true });
});

test('generator fixture matches the pinned implementation', () => {
  const fixture = readFixture<{ seed: string; sequence: string[] }>(
    'block-generator.seed-sanmar-up.json',
  );
  const generator = new BlockGenerator(fixture.seed);
  assert.deepEqual(
    Array.from({ length: fixture.sequence.length }, () => generator.next()),
    fixture.sequence,
  );
  for (const type of fixture.sequence) {
    assert.ok(ALL_BLOCK_TYPES.includes(type as BlockType));
  }
});

test('authorized effect fixture has the shared shape', () => {
  const effect = readFixture<Record<string, unknown>>(
    'authorized-effect-gravity.example.json',
  );
  assert.equal(typeof effect.effectId, 'string');
  assert.equal(typeof effect.kind, 'string');
  assert.equal(typeof effect.durationMs, 'number');
  assert.equal(typeof effect.expiresAt, 'string');
  assert.ok(Number.isFinite(Date.parse(effect.expiresAt as string)));
});

test('gameplay view fixture uses a known state and block type', () => {
  const view = readFixture<Record<string, unknown>>(
    'gameplay-view.example.json',
  );
  assert.ok(
    ['ready', 'aiming', 'falling', 'settling', 'rebuilding', 'paused'].includes(
      view.state as string,
    ),
  );
  assert.ok(ALL_BLOCK_TYPES.includes(view.nextBlock as BlockType));
});
