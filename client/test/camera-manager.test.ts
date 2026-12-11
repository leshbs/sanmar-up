import test from 'node:test';
import assert from 'node:assert/strict';
import type { PhysicsBlock } from '@sanmar/shared';
import { CameraManager, GameRules } from '../src/game/index.js';

function block(id: string, topYWorldPx: number): PhysicsBlock {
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
  };
}

test('camera starts around the foundation with shoulder space', () => {
  const camera = new CameraManager(new GameRules());
  assert.equal(camera.centerYWorldPx, 850);
  assert.deepEqual(camera.viewport, {
    topYWorldPx: 400,
    bottomYWorldPx: 1300,
    centerYWorldPx: 850,
  });
});

test('camera follows the tower peak and keeps shoulder space', () => {
  const camera = new CameraManager(new GameRules(), { followSmoothingMs: 0 });
  camera.update(16, 0, true);
  assert.equal(camera.centerYWorldPx, 250);
  assert.equal(camera.viewport.topYWorldPx, -200);
  assert.equal(camera.viewport.bottomYWorldPx, 700);
});

test('camera returns to the foundation when the tower is rebuilt', () => {
  const camera = new CameraManager(new GameRules(), { followSmoothingMs: 0 });
  camera.update(16, -2000, true);
  assert.ok(camera.centerYWorldPx < 0);

  camera.update(16, null, false);
  assert.equal(camera.centerYWorldPx, 850);
});

test('dead zone prevents micro-jitter', () => {
  const camera = new CameraManager(new GameRules(), {
    followSmoothingMs: 0,
    deadZoneWorldPx: 16,
  });
  const before = camera.centerYWorldPx;
  camera.update(16, 584, true);
  assert.equal(camera.centerYWorldPx, before);
});

test('follow speed is capped', () => {
  const camera = new CameraManager(new GameRules(), {
    followSmoothingMs: 250,
    maxFollowSpeedWorldPxPerSec: 100,
  });
  const before = camera.centerYWorldPx;
  camera.update(16, 0, true);
  assert.ok(Math.abs(camera.centerYWorldPx - before) <= 100 * 0.016 + 1e-6);
});

test('render culling filters blocks without mutating the physics list', () => {
  const camera = new CameraManager(new GameRules());
  const blocks = [block('visible', 500), block('far-below', 2000), block('far-above', -4000)];
  const visible = camera.getVisibleBlocks(blocks);
  assert.deepEqual(visible.map((item) => item.id), ['visible']);
  assert.equal(blocks.length, 3, 'culling must not remove physics bodies');
  assert.equal(camera.isBlockVisible(blocks[0] as PhysicsBlock), true);
  assert.equal(camera.isBlockVisible(blocks[1] as PhysicsBlock), false);
  assert.equal(camera.isBlockVisible(blocks[2] as PhysicsBlock), false);
});

test('padding keeps near-viewport blocks visible', () => {
  const camera = new CameraManager(new GameRules());
  const near = block('near', 1500 + 100);
  assert.equal(camera.isBlockVisible(near, 0), false);
  assert.equal(camera.isBlockVisible(near, 300), true);
});
