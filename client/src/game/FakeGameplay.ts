import { SHAPES, type Block, type BlockType, type ChallengeEffect, type EffectOutcome, type GameplayPort, type Result, type View } from './GameplayPort.js';
const supported = ['knockback','wobble','gravity','stability','shield','stabilizer','anchor','slow_motion','preview'];
const types: BlockType[] = ['T','L','O','I','S','J','Z'];
const success: Result = {ok:true};
const reject = (reason: 'INVALID_STATE' | 'OUT_OF_BOUNDS' | 'OVERLAP'): Result => ({ok:false,reason});
const cell = 30, foundation = 570, width = 300;
function extents(block: Block) {
 const cells = SHAPES[block.type], xs = cells.map(c=>c[0]), ys = cells.map(c=>c[1]);
 const cx=(Math.max(...xs)+1)/2, cy=(Math.max(...ys)+1)/2, a=block.rotationDeg*Math.PI/180;
 const points=cells.flatMap(([x,y])=>[[x,y],[x+1,y],[x,y+1],[x+1,y+1]].map(([px,py])=>({x:(px!-cx)*Math.cos(a)-(py!-cy)*Math.sin(a),y:(px!-cx)*Math.sin(a)+(py!-cy)*Math.cos(a)})));
 return {left:Math.min(...points.map(p=>p.x))*cell,right:Math.max(...points.map(p=>p.x))*cell,top:Math.min(...points.map(p=>p.y))*cell,bottom:Math.max(...points.map(p=>p.y))*cell};
}
export class FakeGameplay implements GameplayPort {
 private listeners = new Set<(v:View)=>void>(); private timer: ReturnType<typeof setInterval>; private elapsed=0; private index=0; private id=0; private beforePause: View['state']='aiming';
 private view: View;
 constructor() {
  let best=0; try { const n=Number(localStorage.getItem('sanmar-local-best')); if(Number.isFinite(n) && n>0) best=n; } catch { /* storage optional */ }
  this.view={state:'aiming',livesRemaining:3,currentHeightM:0,localPersonalBestM:best,verifiedPersonalBestM:null,activeBlock:null,nextBlock:types[1]!,blocks:[],camera:{topWorldPx:0,widthWorldPx:width,heightWorldPx:600},cellSizeWorldPx:cell,foundationTopY:foundation}; this.spawn();
  this.timer=setInterval(()=>this.tick(50),50);
 }
 private spawn() { const type=types[this.index++ % types.length]!; const top=this.top(); this.view.activeBlock={id:String(++this.id),type,xWorldPx:150,yWorldPx:Math.min(105,top-90),rotationDeg:0}; this.view.nextBlock=types[this.index % types.length]!; this.view.state='aiming'; this.camera(); }
 private top() { return Math.min(foundation,...this.view.blocks.map(b=>b.yWorldPx+extents(b).top)); }
 private camera() { this.view.camera={...this.view.camera,topWorldPx:Math.min(0,this.top()-460)}; }
 private emit() { const snapshot=this.getView(); this.listeners.forEach(fn=>fn(snapshot)); }
 getView(): View { return structuredClone(this.view); }
 subscribe(fn:(v:View)=>void) { this.listeners.add(fn); fn(this.getView()); return ()=>{this.listeners.delete(fn)}; }
 applyEffect(effect:ChallengeEffect):EffectOutcome { if(effect.expiresAt===null)return 'IGNORED'; if(Date.parse(effect.expiresAt)<=Date.now())return 'EXPIRED'; if(!supported.includes(effect.kind))return 'UNSUPPORTED'; this.emit(); return 'APPLIED'; }
 supportsEffect(kind:string) { return supported.includes(kind); }
 moveTo(x:number):Result { const b=this.view.activeBlock; if(this.view.state!=='aiming'||!b)return reject('INVALID_STATE'); const e=extents(b); if(!Number.isFinite(x)||x+e.left<0||x+e.right>width)return reject('OUT_OF_BOUNDS'); b.xWorldPx=x; this.emit(); return success; }
 rotate():Result { const b=this.view.activeBlock; if(this.view.state!=='aiming'||!b)return reject('INVALID_STATE'); const candidate={...b,rotationDeg:(b.rotationDeg+90)%360}, e=extents(candidate); if(candidate.xWorldPx+e.left<0||candidate.xWorldPx+e.right>width)return reject('OUT_OF_BOUNDS'); if(candidate.yWorldPx+e.bottom>this.top())return reject('OVERLAP'); b.rotationDeg=candidate.rotationDeg; this.emit(); return success; }
 drop():Result { if(this.view.state!=='aiming')return reject('INVALID_STATE'); this.view.state='falling'; this.emit(); return success; }
 pause():Result { if(!['aiming','falling','settling'].includes(this.view.state))return reject('INVALID_STATE'); this.beforePause=this.view.state; this.view.state='paused'; this.emit(); return success; }
 resume():Result { if(this.view.state!=='paused')return reject('INVALID_STATE'); this.view.state=this.beforePause; this.emit(); return success; }
 resumeAfterQuiz():boolean { if(this.view.state!=='gameover')return false; this.view.livesRemaining=1; this.spawn(); this.emit(); return true; }
 restart():void { this.elapsed=0; this.index=0; this.view.blocks=[]; this.view.currentHeightM=0; this.view.livesRemaining=3; this.view.activeBlock=null; this.spawn(); this.emit(); }
 rebuild():Result { if(this.view.state!=='rebuilding')return reject('INVALID_STATE'); this.view.blocks=[]; this.view.currentHeightM=0; this.elapsed=0; this.spawn(); this.emit(); return success; }
 private tick(ms:number) { const b=this.view.activeBlock; if(this.view.state==='falling' && b) { b.yWorldPx+=ms*.35; const bottom=this.top(); if(b.yWorldPx+extents(b).bottom>=bottom) { b.yWorldPx=bottom-extents(b).bottom; this.view.state='settling'; this.elapsed=0; } this.emit(); } else if(this.view.state==='settling' && b) { this.elapsed+=ms; if(this.elapsed>=400) { this.view.blocks=[...this.view.blocks,b]; this.view.activeBlock=null; this.view.currentHeightM=Math.max(0,(foundation-this.top())/60); this.view.localPersonalBestM=Math.max(this.view.localPersonalBestM,this.view.currentHeightM); try {localStorage.setItem('sanmar-local-best',String(this.view.localPersonalBestM));} catch { /* optional */ } if(this.view.blocks.length>=5) { this.view.blocks=this.view.blocks.slice(0,2); this.view.currentHeightM=Math.max(0,(foundation-this.top())/60); this.view.state='rebuilding'; this.camera(); } else this.spawn(); this.emit(); } } }
 dispose() { clearInterval(this.timer); this.listeners.clear(); }
}
