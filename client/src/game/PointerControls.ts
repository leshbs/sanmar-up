import { getShapeWorldSize } from '@sanmar/shared';
import type { GameplayPort, View } from './GameplayPort.js';

/** Pointer coordinates use the displayed canvas, not the surrounding letterbox. */
export function installPointerControls(
  arena: HTMLElement,
  getCanvas: () => HTMLCanvasElement | null,
  getPort: () => GameplayPort | undefined,
  onHolding: (holding: boolean) => void,
): { sync(view: View): void; dispose(): void } {
  let held: { pointerId: number; blockId: string } | null = null;
  let mouseX: number | null = null;
  let aimedBlockId: string | null = null;
  const clear = () => {
    if (!held) return;
    held = null;
    onHolding(false);
  };
  const move = (clientX: number) => {
    const port = getPort(), view = port?.getView(), canvas = getCanvas();
    if (!port || !view || view.state !== 'aiming' || !view.activeBlock || !canvas) return;
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || !Number.isFinite(clientX)) return;
    const width = view.camera.widthWorldPx;
    const half = getShapeWorldSize(view.activeBlock.type, view.activeBlock.rotationDeg, view.cellSizeWorldPx).widthWorldPx / 2;
    port.moveTo(Math.max(half, Math.min(width - half, (clientX - rect.left) * width / rect.width)));
  };
  const down = (event: PointerEvent) => {
    if (event.pointerType !== 'touch' || held || !event.isPrimary) return;
    const view = getPort()?.getView();
    if (view?.state !== 'aiming' || !view.activeBlock) return;
    mouseX = null;
    held = { pointerId: event.pointerId, blockId: view.activeBlock.id };
    arena.setPointerCapture(event.pointerId);
    onHolding(true);
    move(event.clientX);
    event.preventDefault();
  };
  const motion = (event: PointerEvent) => {
    if (event.pointerType === 'mouse') {
      mouseX = event.clientX;
      if (!held) move(event.clientX);
    } else if (held?.pointerId === event.pointerId) {
      move(event.clientX);
      event.preventDefault();
    }
  };
  const up = (event: PointerEvent) => {
    if (held?.pointerId !== event.pointerId) return;
    const port = getPort(), view = port?.getView();
    if (view?.state === 'aiming' && view.activeBlock?.id === held.blockId) {
      move(event.clientX);
      clear();
      port?.drop();
    } else clear();
  };
  const cancel = (event: PointerEvent) => { if (held?.pointerId === event.pointerId) clear(); };
  arena.addEventListener('pointerdown', down);
  window.addEventListener('pointermove', motion);
  window.addEventListener('pointerup', up);
  window.addEventListener('pointercancel', cancel);
  arena.addEventListener('lostpointercapture', cancel);
  return {
    sync(view) {
      if (held && (view.state !== 'aiming' || view.activeBlock?.id !== held.blockId)) clear();
      if (!held && mouseX !== null && view.state === 'aiming' && view.activeBlock && view.activeBlock.id !== aimedBlockId) {
        aimedBlockId = view.activeBlock.id;
        move(mouseX);
      }
    },
    dispose() {
      clear();
      arena.removeEventListener('pointerdown', down);
      window.removeEventListener('pointermove', motion);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', cancel);
      arena.removeEventListener('lostpointercapture', cancel);
    },
  };
}
