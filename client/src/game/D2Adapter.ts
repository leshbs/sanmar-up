import { GameplayEngine } from './GameplayEngine.js';
import { FakePhysicsPort } from './testing/FakePhysicsPort.js';
import { GameRules } from './rules/GameRules.js';
import { CameraManager } from './camera/CameraManager.js';
import type { ChallengeEffect, EffectOutcome, GameplayPort, Result, View } from './GameplayPort.js';
import { applyEffectInput, challengeEffectInput, powerUpEffectInput, type PowerUpActivationInput } from './effects.js';

export class D2Adapter implements GameplayPort {
 private rules = new GameRules({boardLeftWorldPx:0,boardRightWorldPx:300,foundationTopY:570});
 private physics = new FakePhysicsPort(this.rules);
 private engine:GameplayEngine;
 private frame=0; private previous=0; private best=0;
 constructor(){
  try {const n=Number(localStorage.getItem('sanmar-local-best'));if(Number.isFinite(n)&&n>0)this.best=n;} catch { /* optional */ }
  const camera=new CameraManager(this.rules,{viewportWidthWorldPx:300,viewportHeightWorldPx:600,shoulderSpaceWorldPx:480});
  this.engine=new GameplayEngine({physics:this.physics,rules:this.rules,camera,seed:crypto.randomUUID(),rulesetId:'standard',rulesetVersion:'1.0.0',localPersonalBestM:this.best});
  const loop=(now:number)=>{if(this.previous)this.engine.tick(Math.min(now-this.previous,100));this.previous=now;this.frame=requestAnimationFrame(loop);};this.frame=requestAnimationFrame(loop);
 }
 getView():View {const v=this.engine.getView();const top=this.engine.getCameraViewport().topYWorldPx;return {...v,blocks:this.engine.getRenderBlocks().filter(b=>b.id!==v.activeBlock?.id && b.phase!=='removed'),camera:{topWorldPx:top,widthWorldPx:300,heightWorldPx:600},cellSizeWorldPx:this.rules.config.cellSizeWorldPx,foundationTopY:this.rules.config.foundationTopY};}
 subscribe(fn:(view:View)=>void){return this.engine.subscribe(()=>{const v=this.getView();if(v.localPersonalBestM>this.best){this.best=v.localPersonalBestM;try{localStorage.setItem('sanmar-local-best',String(this.best));}catch{/* optional */}}fn(v);});}
 moveTo(x:number){return this.engine.moveTo(x);} rotate(){return this.engine.rotate();} drop(){return this.engine.drop();}
 pause():Result{if(!['aiming','falling','settling'].includes(this.engine.getView().state))return {ok:false,reason:'INVALID_STATE'};this.engine.pause();return {ok:true};}
 resume():Result{if(this.engine.getView().state!=='paused')return {ok:false,reason:'INVALID_STATE'};this.engine.resume();return {ok:true};}
 applyEffect(effect:ChallengeEffect):EffectOutcome{const input=challengeEffectInput({effectId:effect.effectId,kind:effect.kind as ChallengeEffect['kind'] as never,magnitude:effect.magnitude,durationMs:effect.durationMs,startsAt:effect.startsAt??null,expiresAt:effect.expiresAt});return input?applyEffectInput(e=>this.engine.applyAuthorizedEffect(e),input):'IGNORED';}
 supportsEffect(kind:string){return this.engine.supportsEffectKind(kind);}
 activatePowerUp(activation:PowerUpActivationInput):EffectOutcome{return applyEffectInput(e=>this.engine.applyAuthorizedEffect(e),powerUpEffectInput(activation));}
 rebuild():Result{if(this.engine.getView().state!=='rebuilding')return {ok:false,reason:'INVALID_STATE'};this.engine.rebuild();return {ok:true};}
 dispose(){cancelAnimationFrame(this.frame);this.engine.resetSession();}
}
