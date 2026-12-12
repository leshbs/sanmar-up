import { SocketClient } from '../services/SocketClient.js';
import { HttpApiClient, ApiClientError } from '../services/ApiClient.js';
import { createOnlineOperations } from './operations.js';
import { loginSchema, registerSchema, type ActiveSessionDto, type LeaderboardEntry, type ScoreDto } from '@sanmar/shared';

const escape = (s: string) => s.replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!));
const height = (n: number | null) => n === null ? 'Belum ada' : `${n.toFixed(1)} m`;
const scoreLabel: Record<ScoreDto['status'], string> = { pending:'Menunggu verifikasi', verified:'Terverifikasi', rejected:'Ditolak' };

export class OnlineScreen {
 private token: string | null = null;
 private socket: SocketClient | null = null;
 private rankingsRevision = 0;
 private scoresRevision = 0;
 private readonly api = new HttpApiClient({baseUrl:'', getAccessToken:()=>this.token, onTokens:t=>{this.token=t?.accessToken ?? null;}});
 private readonly operations = createOnlineOperations(this.api);
 private active: ActiveSessionDto['session'] = null;
 private rankingCursor: string | null = null;
 private scoreCursor: string | null = null;
 private rankings: LeaderboardEntry[] = [];
 private scores: ScoreDto[] = [];
 private pendingCreate: ReturnType<typeof this.operations.createSession> | null = null;
 private pendingFinish: ReturnType<typeof this.operations.finish> | null = null;
 private disposed = false;
 private busy = false;
 constructor(private root: HTMLElement, private back: () => void) {}
 async open() { this.shell(); this.message('Menghubungkan akun…'); try { await this.api.refresh(); if(!this.disposed) await this.dashboard(); } catch(e) { if(this.disposed)return; this.auth(); if(e instanceof ApiClientError && e.status===0) this.message('Tidak terhubung. Periksa server dan coba lagi.',true); } }
 private shell() { this.root.innerHTML=`<main class="online"><header><div><div class="small-brand">SANMAR <b>UP!</b></div><small>AKUN &amp; KOMPETISI</small></div><button id="online-back" class="icon-button" aria-label="Kembali ke menu">←</button></header><p id="online-message" class="online-message" role="status" aria-live="polite"></p><div id="online-content"></div></main>`; this.find<HTMLButtonElement>('#online-back').onclick=()=>{this.disposed=true;this.socket?.stop();this.back();}; }
 private find<T extends Element>(selector:string):T { return this.root.querySelector<T>(selector)!; }
 private message(s:string, error=false) { const el=this.find<HTMLElement>('#online-message'); el.textContent=s; el.classList.toggle('error',error); }
 private explain(e:unknown) { if(e instanceof ApiClientError) { if(e.status===0)return 'Tidak terhubung. Periksa koneksi atau server, lalu coba lagi.'; if(e.status===401)return 'Sesi login berakhir. Silakan masuk lagi.'; if(e.status===409)return 'Ada konflik sesi atau data. Muat ulang untuk melihat keadaan terbaru.'; return e.message; } return 'Terjadi kesalahan. Silakan coba lagi.'; }
 private async run(work:()=>Promise<void>) { if(this.busy)return; this.busy=true; try {await work();} catch(e) {if(!this.disposed)this.message(this.explain(e),true);} finally {this.busy=false;} }
 private auth(mode:'login'|'register'='login') {
  this.token=null;
  this.find<HTMLElement>('#online-content').innerHTML=`<section class="online-card"><h1>${mode==='login'?'Masuk':'Buat akun'}</h1><p>${mode==='login'?'Masuk untuk melihat sesi dan skor online.':'Akun ini untuk latihan. Pendaftaran kompetisi SMP belum dibuka.'}</p>${mode==='register'?'<p class="muted">Untuk kompetisi nanti, panitia akan meminta nama lengkap, sekolah, dan screenshot follow serta repost Instagram. Cara persetujuan orang tua atau wali masih disiapkan; jangan kirim data atau screenshot melalui formulir latihan ini.</p>':''}<form id="auth-form">${mode==='register'?'<label>Nama pengguna<input name="username" autocomplete="username" required minlength="3" maxlength="24"></label>':''}<label>Email<input name="email" type="email" autocomplete="email" required></label><label>Kata sandi<input name="password" type="password" autocomplete="${mode==='login'?'current-password':'new-password'}" required minlength="${mode==='login'?'1':'8'}"></label><button class="primary" type="submit">${mode==='login'?'Masuk':'Daftar'}</button></form><button class="text-button" id="auth-switch">${mode==='login'?'Belum punya akun? Daftar':'Sudah punya akun? Masuk'}</button><button class="text-button" id="reconnect">Coba hubungkan kembali</button></section>`;
  this.find<HTMLButtonElement>('#auth-switch').onclick=()=>{this.message('');this.auth(mode==='login'?'register':'login');};
  this.find<HTMLButtonElement>('#reconnect').onclick=()=>void this.run(async()=>{this.message('Menghubungkan…');await this.api.refresh();if(!this.disposed)await this.dashboard();});
  this.find<HTMLFormElement>('#auth-form').onsubmit=e=>{e.preventDefault();const form=e.currentTarget as HTMLFormElement, data=new FormData(form);void this.run(async()=>{const email=String(data.get('email')),password=String(data.get('password'));this.message('Memproses…');if(mode==='register'){const parsed=registerSchema.safeParse({username:String(data.get('username')),email,password});if(!parsed.success){this.message('Periksa nama pengguna, email, dan kata sandi (minimal 8 karakter).',true);return;}await this.api.register(parsed.data);if(this.disposed)return;this.auth();this.message('Akun dibuat. Silakan masuk.');}else{const parsed=loginSchema.safeParse({email,password});if(!parsed.success){this.message('Periksa email dan kata sandi.',true);return;}await this.api.login(parsed.data);if(!this.disposed)await this.dashboard();}});};
 }
 private async dashboard() {
  this.message('Memuat profil dan sesi…');
  const [profile,active] = await Promise.all([this.api.getProfile(),this.api.getActiveSession()]);
  if(this.disposed)return;
  this.active=active.data.session;
  this.find<HTMLElement>('#online-content').innerHTML=`<section class="online-card"><div class="row"><div><small>PROFIL</small><h1>${escape(profile.data.username)}</h1></div><button id="logout" class="small-button">Keluar</button></div><p>Best terverifikasi: <strong>${height(profile.data.verifiedPersonalBestM)}</strong></p><h2>Sesi online</h2><div id="session"></div><p class="muted">Permainan dan pemulihan menara belum terhubung ke gameplay D2. Demo lokal tidak mengirim skor.</p></section><section class="online-card"><div class="row"><h2>Leaderboard</h2><div><button id="reconnect-dashboard" class="small-button">Hubungkan ulang</button> <button id="reload" class="small-button">Muat ulang</button></div></div><div id="rankings">Memuat…</div><button id="more-rankings" class="small-button hidden">Halaman berikutnya</button></section><section class="online-card"><h2>Riwayat skor</h2><div id="scores">Memuat…</div><button id="more-scores" class="small-button hidden">Halaman berikutnya</button></section>`;
  this.renderSession();
  this.find<HTMLButtonElement>('#logout').onclick=()=>void this.run(async()=>{this.message('Keluar…');await this.api.logout();this.socket?.stop();this.socket=null;if(this.disposed)return;this.pendingCreate=null;this.pendingFinish=null;this.auth();this.message('Anda telah keluar.');});
  this.find<HTMLButtonElement>('#reconnect-dashboard').onclick=()=>void this.run(async()=>{this.message('Menghubungkan ulang…');try{await this.api.refresh();if(!this.disposed)await this.dashboard();}catch(e){if(e instanceof ApiClientError && e.status===401){this.auth();this.message('Sesi login berakhir. Silakan masuk lagi.',true);}else throw e;}});
  if(!this.socket){const url=new URL('/api/realtime',location.href);url.protocol=url.protocol==='https:'?'wss:':'ws:';this.socket=new SocketClient({api:this.api,url:url.href,onReady:()=>{void this.refreshRealtime();},onEvent:()=>{void this.refreshRealtime();}});this.socket.start();}
  this.find<HTMLButtonElement>('#reload').onclick=()=>void this.run(async()=>{await this.dashboard();});
  this.find<HTMLButtonElement>('#more-rankings').onclick=()=>void this.run(async()=>this.loadRankings(true));
  this.find<HTMLButtonElement>('#more-scores').onclick=()=>void this.run(async()=>this.loadScores(true));
  this.message('');
  await Promise.all([this.loadRankings(false),this.loadScores(false)]);
 }
 private async refreshRealtime() { if(this.disposed||!this.root.querySelector('#rankings'))return; await Promise.all([this.loadRankings(false),this.loadScores(false)]); }
 private renderSession() {
  const slot=this.find<HTMLElement>('#session');
  if(this.active) { slot.innerHTML=`<p>Sesi aktif: <strong>${escape(this.active.sessionId)}</strong><br>Aturan ${escape(this.active.rulesetId)} · aksi tersimpan ${this.active.acceptedThroughSeq}</p><button class="small-button" id="finish">Akhiri sesi</button>`;
   this.find<HTMLButtonElement>('#finish').onclick=()=>void this.run(async()=>{if(!this.active)return; this.pendingFinish??=this.operations.finish(this.active.sessionId,this.active.acceptedThroughSeq);this.message('Mengakhiri sesi…'); await this.pendingFinish();if(this.disposed)return;this.pendingFinish=null;this.pendingCreate=null;await this.dashboard();});
  } else {slot.innerHTML='<p>Belum ada sesi aktif.</p><button class="small-button" id="create">Buat sesi online</button>';this.find<HTMLButtonElement>('#create').onclick=()=>void this.run(async()=>{this.pendingCreate??=this.operations.createSession('standard');this.message('Membuat sesi…');try {await this.pendingCreate();if(this.disposed)return;this.pendingCreate=null;await this.dashboard();}catch(e){if(this.disposed)return;if(e instanceof ApiClientError&&e.status===409){this.pendingCreate=null;await this.dashboard();this.message('Sesi aktif sudah ada; metadata berhasil dimuat.');}else throw e;}});}
 }
 private async loadRankings(more:boolean) { const revision=++this.rankingsRevision; const box=this.find<HTMLElement>('#rankings'); if(!more){this.rankings=[];this.rankingCursor=null;} try{const response=await this.api.getLeaderboard({limit:10,...(more&&this.rankingCursor?{cursor:this.rankingCursor}:{})});if(this.disposed||revision!==this.rankingsRevision||!box.isConnected)return;this.rankings.push(...response.data.items);this.rankingCursor=response.data.nextCursor;box.innerHTML=this.rankings.length?this.rankings.map(r=>`<div class="rank-row"><b>#${r.rank} ${escape(r.username)}</b><span>Skor ${height(r.scoreHeightM)}</span></div>`).join(''):'<p class="muted">Belum ada skor terverifikasi.</p>';this.find<HTMLButtonElement>('#more-rankings').classList.toggle('hidden',!this.rankingCursor);}catch(e){if(!this.disposed){if(!more)box.textContent='Leaderboard tidak dapat dimuat.';this.message(this.explain(e),true);}} }
 private async loadScores(more:boolean) { const revision=++this.scoresRevision; const box=this.find<HTMLElement>('#scores');if(!more){this.scores=[];this.scoreCursor=null;}try{const response=await this.api.listScores({limit:10,...(more&&this.scoreCursor?{cursor:this.scoreCursor}:{})});if(this.disposed||revision!==this.scoresRevision||!box.isConnected)return;this.scores.push(...response.data.items);this.scoreCursor=response.data.nextCursor;box.innerHTML=this.scores.length?this.scores.map(s=>`<div class="score-row"><strong>${height(s.heightM)}</strong><span>${scoreLabel[s.status]}${s.rejectionCode?` · ${escape(s.rejectionCode)}`:''}</span></div>`).join(''):'<p class="muted">Belum ada skor.</p>';this.find<HTMLButtonElement>('#more-scores').classList.toggle('hidden',!this.scoreCursor);}catch(e){if(!this.disposed){if(!more)box.textContent='Riwayat skor tidak dapat dimuat.';this.message(this.explain(e),true);}} }
}
