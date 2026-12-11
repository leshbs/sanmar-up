import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ALL_BLOCK_TYPES,
  BlockGenerator,
  hashSeed,
} from '../src/game/index.js';

test('hashSeed is stable', () => {
  assert.equal(hashSeed(''), 2166136261);
  assert.equal(hashSeed('sanmar-up'), 3670412863);
  assert.equal(hashSeed('sanmar-up'), hashSeed('sanmar-up'));
});

test('seven-bag draws every shape exactly once per bag', () => {
  const generator = new BlockGenerator('bag-check');
  for (let bag = 0; bag < 25; bag += 1) {
    const draw = Array.from({ length: 7 }, () => generator.next());
    assert.deepEqual([...draw].sort(), [...ALL_BLOCK_TYPES].sort());
    assert.equal(new Set(draw).size, 7);
  }
});

test('generator never repeats the last shape at a bag boundary', () => {
  const generator = new BlockGenerator('boundary-check');
  let previous = generator.next();
  for (let i = 0; i < 300; i += 1) {
    const current = generator.next();
    assert.notEqual(current, previous, `repeat at draw ${i + 1}`);
    previous = current;
  }
});

test('same seed produces the same sequence', () => {
  const a = new BlockGenerator('replay-42');
  const b = new BlockGenerator('replay-42');
  const sequenceA = Array.from({ length: 50 }, () => a.next());
  const sequenceB = Array.from({ length: 50 }, () => b.next());
  assert.deepEqual(sequenceA, sequenceB);
});

test('peek and peekMany do not consume', () => {
  const generator = new BlockGenerator('peek');
  const preview = generator.peekMany(5);
  assert.equal(generator.peek(), preview[0]);
  assert.deepEqual(generator.peekMany(5), preview);
  assert.equal(generator.drawCount, 0);
  assert.deepEqual(Array.from({ length: 5 }, () => generator.next()), preview);
});

test('reset reproduces the original sequence', () => {
  const generator = new BlockGenerator('reset-seed');
  const first = Array.from({ length: 21 }, () => generator.next());
  generator.reset();
  const again = Array.from({ length: 21 }, () => generator.next());
  assert.deepEqual(again, first);
});

test('generator state round-trips', () => {
  const original = new BlockGenerator('state-seed', {
    preventBoundaryRepeat: false,
  });
  for (let i = 0; i < 9; i += 1) original.next();
  const state = original.getState();
  assert.equal(state.preventBoundaryRepeat, false);
  const restored = BlockGenerator.fromState(state);
  assert.deepEqual(restored.peekMany(20), original.peekMany(20));
  assert.equal(restored.drawCount, original.drawCount);
});

test('reset can switch to a different seed', () => {
  const generator = new BlockGenerator('first-seed');
  generator.next();
  generator.reset('second-seed');
  assert.equal(generator.seed, 'second-seed');
  assert.deepEqual(
    generator.peekMany(20),
    new BlockGenerator('second-seed').peekMany(20),
  );
});

test('weighted mode honours the configured weights', () => {
  const generator = new BlockGenerator('weighted', {
    mode: 'weighted',
    weights: { I: 0, O: 0, T: 0, L: 0, J: 0, S: 0, Z: 1 },
  });
  for (let i = 0; i < 20; i += 1) assert.equal(generator.next(), 'Z');
});

test('pinned test vector for seed "sanmar-up"', () => {
  const generator = new BlockGenerator('sanmar-up');
  assert.deepEqual(Array.from({ length: 14 }, () => generator.next()), [
    'I',
    'T',
    'Z',
    'J',
    'S',
    'L',
    'O',
    'S',
    'J',
    'I',
    'T',
    'Z',
    'O',
    'L',
  ]);
});
