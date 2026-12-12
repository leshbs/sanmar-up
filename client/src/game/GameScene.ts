import Phaser from 'phaser';
import { getShapeWorldSize } from '@sanmar/shared';
import { SHAPES, type GameplayPort, type View } from './GameplayPort.js';
import { BOARD_WIDTH_WORLD_PX, VIEWPORT_HEIGHT_WORLD_PX } from './board.js';

const types = ['I', 'O', 'T', 'L', 'J', 'S', 'Z'] as const;

export class GameScene extends Phaser.Scene {
 private view!: View;
 private unsubscribe?: () => void;
 private blocks?: Phaser.GameObjects.Container;
 private foundation?: Phaser.GameObjects.Image;
 private dropGuide?: Phaser.GameObjects.Graphics;

 constructor(private port: GameplayPort) { super('game'); }

 preload() {
  for (const type of types) this.load.image(`block-${type}`, `/assets/blocks/tetromino_${type}.png`);
  for (const name of ['arena_background', 'board_wall_left', 'board_wall_right', 'foundation']) {
   this.load.image(name, `/assets/arena/${name}.png`);
  }
 }

 create() {
  this.add.image(0, 0, 'arena_background').setOrigin(0).setDisplaySize(BOARD_WIDTH_WORLD_PX, VIEWPORT_HEIGHT_WORLD_PX).setScrollFactor(0);
  // Edge artwork only; it does not create physical walls.
  this.add.image(0, 0, 'board_wall_left').setOrigin(0).setDisplaySize(5, VIEWPORT_HEIGHT_WORLD_PX).setScrollFactor(0);
  this.add.image(BOARD_WIDTH_WORLD_PX, 0, 'board_wall_right').setOrigin(1, 0).setDisplaySize(5, VIEWPORT_HEIGHT_WORLD_PX).setScrollFactor(0);
  this.foundation = this.add.image(0, 0, 'foundation').setOrigin(0).setDisplaySize(BOARD_WIDTH_WORLD_PX, 30);
  this.dropGuide = this.add.graphics();
  this.blocks = this.add.container();
  this.unsubscribe = this.port.subscribe(v => { this.view = v; this.draw(); });
  this.events.once('shutdown', () => this.unsubscribe?.());
 }

 private draw() {
  if (!this.blocks || !this.foundation || !this.dropGuide || !this.view) return;
  const v = this.view;
  this.foundation.setPosition(0, v.foundationTopY);
  this.dropGuide.clear();
  if (v.state === 'aiming' && v.activeBlock) {
   const block = v.activeBlock;
   const height = getShapeWorldSize(block.type, block.rotationDeg, v.cellSizeWorldPx).heightWorldPx;
   const start = Math.max(block.yWorldPx + height / 2, v.camera.topWorldPx);
   const end = Math.min(v.foundationTopY, v.camera.topWorldPx + v.camera.heightWorldPx);
   this.dropGuide.lineStyle(2, 0x245134, 0.65);
   for (let y = start; y < end; y += 16) {
    this.dropGuide.lineBetween(block.xWorldPx, y, block.xWorldPx, Math.min(y + 8, end));
   }
  }
  this.blocks.removeAll(true);
  for (const block of [...v.blocks, ...(v.activeBlock ? [v.activeBlock] : [])]) {
   const rotatedHeight = getShapeWorldSize(block.type, block.rotationDeg, v.cellSizeWorldPx).heightWorldPx;
   if (block.yWorldPx + rotatedHeight / 2 < v.camera.topWorldPx || block.yWorldPx - rotatedHeight / 2 > v.camera.topWorldPx + v.camera.heightWorldPx) continue;
   const cells = SHAPES[block.type];
   const width = (Math.max(...cells.map(c => c[0])) + 1) * v.cellSizeWorldPx;
   const height = (Math.max(...cells.map(c => c[1])) + 1) * v.cellSizeWorldPx;
   const sprite = this.add.image(block.xWorldPx, block.yWorldPx, `block-${block.type}`)
    .setDisplaySize(width, height).setAngle(block.rotationDeg).setAlpha(block.opacity ?? 1);
   this.blocks.add(sprite);
  }
  this.cameras.main.scrollY = v.camera.topWorldPx;
 }
}
