import Phaser from 'phaser';
import { SHAPES, type GameplayPort, type View } from './GameplayPort.js';

const types = ['I', 'O', 'T', 'L', 'J', 'S', 'Z'] as const;

export class GameScene extends Phaser.Scene {
 private view!: View;
 private unsubscribe?: () => void;
 private blocks?: Phaser.GameObjects.Container;
 private foundation?: Phaser.GameObjects.Image;

 constructor(private port: GameplayPort) { super('game'); }

 preload() {
  for (const type of types) this.load.image(`block-${type}`, `/assets/blocks/tetromino_${type}.png`);
  for (const name of ['arena_background', 'board_wall_left', 'board_wall_right', 'foundation']) {
   this.load.image(name, `/assets/arena/${name}.png`);
  }
 }

 create() {
  this.add.image(0, 0, 'arena_background').setOrigin(0).setDisplaySize(300, 600).setScrollFactor(0);
  // Walls mark the edges of the 300-world-pixel board, not new physics bodies.
  this.add.image(0, 0, 'board_wall_left').setOrigin(0).setDisplaySize(5, 600).setScrollFactor(0);
  this.add.image(300, 0, 'board_wall_right').setOrigin(1, 0).setDisplaySize(5, 600).setScrollFactor(0);
  this.foundation = this.add.image(0, 0, 'foundation').setOrigin(0).setDisplaySize(300, 30);
  this.blocks = this.add.container();
  this.unsubscribe = this.port.subscribe(v => { this.view = v; this.draw(); });
  this.events.once('shutdown', () => this.unsubscribe?.());
 }

 private draw() {
  if (!this.blocks || !this.foundation || !this.view) return;
  const v = this.view;
  this.foundation.setPosition(0, v.foundationTopY);
  this.blocks.removeAll(true);
  for (const block of [...v.blocks, ...(v.activeBlock ? [v.activeBlock] : [])]) {
   if (block.yWorldPx < v.camera.topWorldPx - 150 || block.yWorldPx > v.camera.topWorldPx + 750) continue;
   const cells = SHAPES[block.type];
   const width = (Math.max(...cells.map(c => c[0])) + 1) * v.cellSizeWorldPx;
   const height = (Math.max(...cells.map(c => c[1])) + 1) * v.cellSizeWorldPx;
   const sprite = this.add.image(block.xWorldPx, block.yWorldPx, `block-${block.type}`)
    .setDisplaySize(width, height).setAngle(block.rotationDeg);
   this.blocks.add(sprite);
  }
  this.cameras.main.scrollY = v.camera.topWorldPx;
 }
}
