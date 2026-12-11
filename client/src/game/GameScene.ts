import Phaser from 'phaser';
import { SHAPES, type Block, type GameplayPort, type View } from './GameplayPort.js';
const colors: Record<string,number>={I:0x3cabb0,O:0xffc943,T:0xa477c9,L:0xef9e53,J:0x598bd0,S:0x66af6b,Z:0xe77c73};
export class GameScene extends Phaser.Scene {
 private graphics!: Phaser.GameObjects.Graphics; private view!: View; private unsubscribe?:()=>void;
 constructor(private port:GameplayPort) { super('game'); }
 create() { this.graphics=this.add.graphics(); this.unsubscribe=this.port.subscribe(v=>{this.view=v; this.draw();}); this.events.once('shutdown',()=>this.unsubscribe?.()); }
 private drawBlock(b:Block, cell:number) { const g=this.graphics, cells=SHAPES[b.type], cx=(Math.max(...cells.map(c=>c[0]))+1)/2, cy=(Math.max(...cells.map(c=>c[1]))+1)/2, a=b.rotationDeg*Math.PI/180; for(const [x,y] of cells) { const px=x+.5-cx,py=y+.5-cy; const xx=b.xWorldPx+(px*Math.cos(a)-py*Math.sin(a))*cell-cell/2, yy=b.yWorldPx+(px*Math.sin(a)+py*Math.cos(a))*cell-cell/2; g.fillStyle(colors[b.type]!,1); g.fillRoundedRect(xx+1,yy+1,cell-2,cell-2,4); g.lineStyle(2,0x244735,1); g.strokeRoundedRect(xx+1,yy+1,cell-2,cell-2,4); g.fillStyle(0xffffff,.25); g.fillRect(xx+5,yy+4,cell-10,3); } }
 private draw() { if(!this.graphics||!this.view)return; const v=this.view,g=this.graphics; g.clear(); g.fillStyle(0xe4f2dd); g.fillRect(0,v.camera.topWorldPx,300,600); g.lineStyle(1,0xc8dec2,.6); for(let x=30;x<300;x+=30)g.lineBetween(x,v.camera.topWorldPx,x,v.camera.topWorldPx+600); g.fillStyle(0x386e4d); g.fillRect(0,v.foundationTopY,300,30); for(const b of [...v.blocks,...(v.activeBlock?[v.activeBlock]:[])]) { if(b.yWorldPx>v.camera.topWorldPx-150&&b.yWorldPx<v.camera.topWorldPx+750)this.drawBlock(b,v.cellSizeWorldPx); } this.cameras.main.scrollY=v.camera.topWorldPx; }
}
