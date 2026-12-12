import Phaser from 'phaser';
import { createGameplay } from './game/composition.js';
import { installPointerControls } from './game/PointerControls.js';
import { GameScene } from './game/GameScene.js';
import { BOARD_WIDTH_WORLD_PX, VIEWPORT_HEIGHT_WORLD_PX } from './game/board.js';
import { SHAPES, type ChallengeEffect, type EffectOutcome, type GameplayPort, type Result, type View } from './game/GameplayPort.js';
import type { SocketClient } from './online/SocketClient.js';
import { HttpApiClient } from './services/ApiClient.js';
import './style.css';
import { setupOfflineShell } from './pwa.js';
import { OnlineScreen } from './online/OnlineScreen.js';
import { ContinueQuizScreen } from './online/ContinueQuizScreen.js';
const app=document.querySelector<HTMLDivElement>('#app')!;
let port:GameplayPort|undefined, game:Phaser.Game|undefined, unsubscribe:(()=>void)|undefined, audio=true, context:AudioContext|undefined;
let lastView:View|undefined;
let pointerControls:ReturnType<typeof installPointerControls>|undefined, holding=false;
let continueQuiz:ContinueQuizScreen|undefined;
/** The live gameplay port, so a challenge effect can reach the running game. */
let gameplay:GameplayPort|undefined;
/** Only a tested account session can receive realtime events. */
let realtime:SocketClient|undefined;
const effectLabels:Record<string,string>={knockback:'Menara diguncang!',wobble:'Menara bergoyang!',gravity:'Gravitasi naik!',stability:'Menara jadi goyah!',shield:'Perisai aktif.',stabilizer:'Penstabil aktif.',anchor:'Jangkar aktif.',slow_motion:'Gerak lambat aktif.',preview:'Pratinjau aktif.'};
function sound(frequency=450) { if(!audio)return; try { context??=new AudioContext(); const o=context.createOscillator(),g=context.createGain(); o.frequency.value=frequency; g.gain.setValueAtTime(.035,context.currentTime); g.gain.exponentialRampToValueAtTime(.001,context.currentTime+.09); o.connect(g).connect(context.destination); o.start(); o.stop(context.currentTime+.09); } catch { /* audio optional */ } }
function audioButton() { const b=document.querySelector<HTMLButtonElement>('#audio'); if(b) { b.innerHTML=`<img class="inline-icon" src="/assets/ui/${audio?'10_audio_on':'11_audio_off'}_normal.png" alt=""> ${audio?'Suara: aktif':'Suara: mati'}`; b.setAttribute('aria-pressed',String(audio)); b.onclick=()=>{audio=!audio; audioButton(); if(audio)sound();}; } }
function menu() { continueQuiz?.dispose(); continueQuiz=undefined; pointerControls?.dispose(); pointerControls=undefined; holding=false; realtime?.stop(); realtime=undefined; unsubscribe?.(); port?.dispose(); game?.destroy(true); port=undefined; gameplay=undefined; game=undefined; lastView=undefined; app.innerHTML=`<main class="menu"><img class="brand-image" src="/assets/brand/wordmark.png" alt="SANMAR UP!"><p class="eyebrow">STACK · BALANCE · REPEAT</p><div class="menu-art" aria-hidden="true"><img src="/assets/blocks/tetromino_T.png" alt=""><img src="/assets/blocks/tetromino_L.png" alt=""></div><h1>Bangun lebih tinggi.</h1><p>Susun balok, jaga keseimbangan, dan kalahkan rekor lokalmu.</p><button class="primary" id="play">Mulai bermain <span>→</span></button><button class="secondary" id="online">Akun &amp; leaderboard</button><button class="secondary" id="audio"></button><p class="note">Mode demo lokal · Fisika dan skor online belum terhubung</p></main>`; document.querySelector<HTMLButtonElement>('#play')!.onclick=start; document.querySelector<HTMLButtonElement>('#online')!.onclick=()=>{const screen=new OnlineScreen(app,menu);void screen.open();}; audioButton(); }
function start() { sound(); app.innerHTML=`<main class="game-shell"><header><div class="small-brand">SANMAR <b>UP!</b><small>DEMO LOKAL</small></div><button class="icon-button" id="pause" aria-label="Jeda permainan"></button></header><section class="stats" aria-label="Statistik permainan"><div><small>TINGGI</small><strong id="height">0.0 <em>m</em></strong></div><div><small>BEST LOKAL</small><b id="best">0.0 m</b></div><div><small>TERVERIFIKASI</small><b id="verified">Belum ada</b></div></section><div class="arena-wrap"><div id="arena" aria-label="Arena permainan"></div><div class="next"><span>BERIKUTNYA</span><div id="preview"></div></div><div id="overlay" class="overlay hidden"></div></div><p id="lives" class="feedback" aria-live="polite">Nyawa: 3 / 3</p><p id="feedback" class="feedback" role="status" aria-live="polite">Putar terlebih dahulu, lalu tahan dan geser untuk menjatuhkan.</p><div class="controls" aria-label="Kontrol permainan"><button data-action="rotate" aria-label="Putar 90 derajat"></button></div><p class="hint">Sentuh, geser, lalu lepas · Desktop: gerakkan mouse, R putar, Spasi jatuhkan · Esc jeda</p></main>`;
 port=createGameplay(); gameplay=port; game=new Phaser.Game({type:Phaser.AUTO,parent:'arena',width:BOARD_WIDTH_WORLD_PX,height:VIEWPORT_HEIGHT_WORLD_PX,backgroundColor:'#e4f2dd',scale:{mode:Phaser.Scale.FIT,autoCenter:Phaser.Scale.CENTER_BOTH},scene:new GameScene(port),audio:{noAudio:true},banner:false});
 pointerControls=installPointerControls(document.querySelector<HTMLElement>('#arena')!,()=>document.querySelector<HTMLCanvasElement>('#arena canvas'),()=>port,value=>{holding=value; const rotate=document.querySelector<HTMLButtonElement>('[data-action=rotate]'); if(rotate)rotate.disabled=holding||lastView?.state!=='aiming';});
 unsubscribe=port.subscribe(render); document.querySelector<HTMLButtonElement>('#pause')!.onclick=()=>act('pause'); document.querySelectorAll<HTMLButtonElement>('[data-action]').forEach(b=>b.addEventListener('click',()=>act(b.dataset.action!))); audioButton(); }
function render(v:View) {
 const previous=lastView;
 lastView=v;
 pointerControls?.sync(v);
 const el=(s:string)=>document.querySelector<HTMLElement>(s)!;
 el('#height').innerHTML=`${v.currentHeightM.toFixed(1)} <em>m</em>`;
 el('#best').textContent=`${v.localPersonalBestM.toFixed(1)} m`;
 el('#verified').textContent=v.verifiedPersonalBestM===null?'Belum ada':`${v.verifiedPersonalBestM.toFixed(1)} m`;
 el('#lives').textContent=`Nyawa: ${v.livesRemaining} / 3`;
 if(v.state==='falling'||v.state==='settling') el('#feedback').textContent='Menunggu menara stabil…';
 else if(v.state==='aiming' && (previous?.state==='falling'||previous?.state==='settling')) el('#feedback').textContent='Putar terlebih dahulu, lalu tahan dan geser untuk menjatuhkan.';
 const p=el('#preview'), cells=SHAPES[v.nextBlock];
 const width=Math.max(...cells.map(([x])=>x))+1, height=Math.max(...cells.map(([,y])=>y))+1;
 p.innerHTML=`<img src="/assets/blocks/tetromino_${v.nextBlock}.png" alt="Balok berikutnya ${v.nextBlock}" style="width:${width*13}px;height:${height*13}px">`;
 document.querySelectorAll<HTMLButtonElement>('[data-action]').forEach(b=>b.disabled=v.state!=='aiming'||holding);
 const overlay=el('#overlay');
 const screen=v.state==='paused'?'paused':v.state==='gameover'?'gameover':'';
 if(overlay.dataset.screen===screen) return;
 overlay.dataset.screen=screen;
 if(v.state==='paused') {
  overlay.classList.remove('hidden');
  overlay.innerHTML=`<div class="dialog"><img class="dialog-icon" src="/assets/ui/05_pause_normal.png" alt=""><h2>Istirahat sebentar.</h2><p>Permainan dijeda.</p><button id="resume" class="primary">Lanjutkan</button><button id="audio" class="secondary"></button><button id="menu" class="text-button">Kembali ke menu</button></div>`;
  el('#resume').onclick=()=>act('resume'); el('#menu').onclick=menu; audioButton();
 } else if(v.state==='gameover') {
  overlay.classList.remove('hidden');
  overlay.innerHTML=`<div class="dialog"><h2>Nyawa habis</h2><p>Jawab quiz untuk melanjutkan atau mulai lagi dari awal.</p><button id="continue-quiz" class="secondary">Jawab quiz</button><button id="restart" class="primary">Mulai dari awal</button><button id="menu" class="text-button">Kembali ke menu</button></div>`;
  el('#continue-quiz').onclick=()=>{continueQuiz??=new ContinueQuizScreen(overlay,()=>{const resumed=port?.resumeAfterQuiz()??false;if(resumed)continueQuiz=undefined;return resumed;},()=>{overlay.dataset.screen='';if(lastView)render(lastView);});void continueQuiz.open();};
  el('#restart').onclick=()=>{continueQuiz?.dispose();continueQuiz=undefined;pointerControls?.dispose();pointerControls=undefined;holding=false;unsubscribe?.();port?.dispose();game?.destroy(true);unsubscribe=undefined;port=undefined;game=undefined;gameplay=undefined;lastView=undefined;start();};
  el('#menu').onclick=menu;
 } else overlay.classList.add('hidden');
}
function act(action:string) { if(!port||!lastView)return; let result:Result; switch(action) { case 'rotate':if(holding)return;result=port.rotate();break; case 'drop':if(holding)return;result=port.drop();break; case 'pause':result=port.pause();break; case 'resume':result=port.resume();break; default:return; } const feedback=document.querySelector<HTMLElement>('#feedback'); if(feedback) feedback.textContent=result.ok?'Siap!':({INVALID_STATE:'Perintah belum tersedia.',OUT_OF_BOUNDS:'Balok mencapai batas arena.',OVERLAP:'Tidak bisa diputar di posisi ini.',NOT_FOUND:'Balok tidak ditemukan.'}[result.reason]); sound(result.ok? (action==='drop'?250:480):150); }
document.addEventListener('keydown',e=>{ if(!port||e.repeat)return; if(['INPUT','TEXTAREA','SELECT'].includes((e.target as HTMLElement).tagName))return; const map:Record<string,string>={'r':'rotate','R':'rotate',' ':'drop',Escape:lastView?.state==='paused'?'resume':'pause'}; const action=map[e.key]; if(action) {e.preventDefault();act(action);} });
/**
 * Entry point for challenge effects and power-ups. The socket client and the
 * challenge screen hand a server payload over; only the live game can act on it,
 * and without a running game the effect simply does not apply (it is temporary
 * and never touches best or verified scores).
 */
export function applyEffectToGame(effect:ChallengeEffect):EffectOutcome {
  if(!gameplay) return 'IGNORED';
  const outcome=gameplay.applyEffect(effect);
  const feedback=document.querySelector<HTMLElement>('#feedback');
  if(feedback && outcome==='APPLIED') feedback.textContent=effectLabels[effect.kind]??'Efek aktif!';
  if(outcome==='APPLIED') sound(250);
  return outcome;
}
/**
 * Realtime is at-most-once, so an event only decides *when* to refetch: the
 * challenge itself (with its resolved effect window) is read over HTTP by
 * whoever shows it and calls `applyEffectToGame`. A missed frame costs nothing.
 */
/** Ticket source for `SocketClient`; the caller passes the token it already holds. */
export function socketTicketSource(token:string|null){ return { createSocketTicket:()=>{ if(!token) return Promise.reject(new Error('belum masuk akun')); return new HttpApiClient({baseUrl:'',getAccessToken:()=>token}).createSocketTicket(); } }; }
export function attachRealtime(client:SocketClient) { realtime?.stop(); realtime=client; }
setupOfflineShell();
menu();
