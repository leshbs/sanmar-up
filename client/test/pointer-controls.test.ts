import test from 'node:test';
import assert from 'node:assert/strict';
import { installPointerControls } from '../src/game/PointerControls.js';
import type { GameplayPort, View } from '../src/game/GameplayPort.js';

function pointer(type: string, values: Record<string, unknown>): Event {
  const event = new Event(type, { cancelable: true });
  Object.assign(event, { pointerType: 'touch', pointerId: 1, isPrimary: true, clientX: 0 }, values);
  return event;
}

function setup() {
  const win = new EventTarget();
  Object.defineProperty(globalThis, 'window', { value: win, configurable: true });
  const arena = new EventTarget() as HTMLElement;
  arena.setPointerCapture = () => {};
  const canvas = { getBoundingClientRect: () => ({ left: 100, width: 200 }) } as HTMLCanvasElement;
  const view = { state: 'aiming', activeBlock: { id: 'a', type: 'O', xWorldPx: 200, yWorldPx: 0, rotationDeg: 0 }, camera: { widthWorldPx: 400 }, cellSizeWorldPx: 40 } as View;
  const moves: number[] = [], holds: boolean[] = [];
  let drops = 0;
  const port = { getView: () => view, moveTo: (x: number) => { moves.push(x); return { ok: true }; }, drop: () => { drops++; view.state = 'falling'; return { ok: true }; } } as GameplayPort;
  const control = installPointerControls(arena, () => canvas, () => port, value => holds.push(value));
  return { win, arena, view, moves, holds, control, get drops() { return drops; } };
}

test('touch hold moves continuously, clamps to board and releases once', () => {
  const t = setup();
  t.arena.dispatchEvent(pointer('pointerdown', { clientX: 161 }));
  t.win.dispatchEvent(pointer('pointermove', { clientX: 173 }));
  assert.deepEqual(t.moves, [122, 146]);
  t.win.dispatchEvent(pointer('pointerup', { clientX: 400 }));
  t.win.dispatchEvent(pointer('pointerup', { clientX: 400 }));
  assert.equal(t.moves.at(-1), 360);
  assert.equal(t.drops, 1);
  assert.deepEqual(t.holds, [true, false]);
  t.control.dispose();
});

test('cancel, pause or another finger cannot drop', () => {
  const t = setup();
  t.arena.dispatchEvent(pointer('pointerdown', { clientX: 150 }));
  t.win.dispatchEvent(pointer('pointerup', { pointerId: 2 }));
  t.win.dispatchEvent(pointer('pointercancel', {}));
  t.win.dispatchEvent(pointer('pointerup', {}));
  assert.equal(t.drops, 0);
  t.arena.dispatchEvent(pointer('pointerdown', { clientX: 150 }));
  t.view.state = 'paused';
  t.control.sync(t.view);
  t.win.dispatchEvent(pointer('pointerup', {}));
  assert.equal(t.drops, 0);
  t.control.dispose();
});

test('mouse moves without pressing and carries its position to the next block', () => {
  const t = setup();
  t.win.dispatchEvent(pointer('pointermove', { pointerType: 'mouse', clientX: 187 }));
  assert.equal(t.moves.at(-1), 174);
  t.view.activeBlock!.id = 'b';
  t.control.sync(t.view);
  assert.equal(t.moves.at(-1), 174);
  assert.equal(t.drops, 0);
  t.control.dispose();
  t.win.dispatchEvent(pointer('pointermove', { pointerType: 'mouse', clientX: 180 }));
  assert.equal(t.moves.at(-1), 174);
});
