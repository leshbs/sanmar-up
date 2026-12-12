import type { ContinueQuizDto, QuizOptionIndex } from '@sanmar/shared';
import { ApiClientError, HttpApiClient } from '../services/ApiClient.js';

/** Practice continuation: the server validates the quiz; local physics remains local. */
export class ContinueQuizScreen {
 private token: string | null = null;
 private readonly api = new HttpApiClient({ baseUrl: '', getAccessToken: () => this.token, onTokens: t => { this.token = t?.accessToken ?? null; } });
 private sessionId: string | null = null;
 private attempt: ContinueQuizDto | null = null;
 private readonly sessionKey = crypto.randomUUID();
 private readonly startKey = crypto.randomUUID();
 private readonly consumeKey = crypto.randomUUID();
 private answer: { index: number; option: QuizOptionIndex; key: string } | null = null;
 private disposed = false;
 private busy = false;
 private pendingConsume = false;
 private timer: ReturnType<typeof setInterval> | null = null;
 constructor(private root: HTMLElement, private resume: () => boolean, private close: () => void) {}
 dispose() { this.disposed = true; if (this.timer) clearInterval(this.timer); }
 private show(html: string) { if (!this.disposed) this.root.innerHTML = html; }
 private find<T extends Element>(selector: string): T { return this.root.querySelector<T>(selector)!; }
 private message(text: string) { const el = this.root.querySelector<HTMLElement>('#quiz-message'); if (el) el.textContent = text; }
 private error(error: unknown): string {
  if (error instanceof ApiClientError) {
   if (error.status === 0) return 'Tidak terhubung. Periksa koneksi dan coba lagi.';
   if (error.status === 401) return 'Sesi masuk berakhir. Kembali dan masuk lagi.';
   if (error.status === 429) return 'Kesempatan quiz sudah dipakai. Coba lagi setelah satu jam.';
   if (error.status === 410) return 'Waktu quiz habis. Mulai permainan baru.';
   if (error.status === 409) return 'Sesi atau hasil quiz berubah. Coba lagi.';
  }
  return 'Permintaan belum berhasil. Coba lagi.';
 }
 private async run(fn: () => Promise<void>, retry: () => void) {
  if (this.busy || this.disposed) return;
  this.busy = true;
  this.root.querySelectorAll<HTMLButtonElement>('button').forEach(b => b.disabled = true);
  this.message('Memproses…');
  try { await fn(); } catch (error) {
   if (!this.disposed) {
    this.show('<div class="dialog"><h2>Belum berhasil</h2><p id="quiz-message" role="status"></p><button id="quiz-retry" class="primary">Coba lagi</button><button id="quiz-back" class="text-button">Kembali</button></div>');
    this.message(this.error(error));
    this.find<HTMLButtonElement>('#quiz-retry').onclick = retry;
    this.find<HTMLButtonElement>('#quiz-back').onclick = () => this.leave();
   }
  } finally {
   this.busy = false;
   if (this.pendingConsume && !this.disposed) { this.pendingConsume = false; this.consume(); }
  }
 }
 private leave() { if (this.timer) clearInterval(this.timer); this.timer = null; this.close(); }
 async open() {
  if (this.answer) { this.submitAnswer(); return; }
  if (this.attempt) { this.renderAttempt(); return; }
  this.show('<div class="dialog"><h2>Quiz untuk lanjut</h2><p role="status">Memeriksa akun…</p></div>');
  try { await this.api.refresh(); if (!this.disposed) this.ready(); }
  catch { if (!this.disposed) this.login(); }
 }
 private login() {
  this.show('<div class="dialog"><h2>Masuk untuk quiz</h2><p>Permainan tetap menunggu selama quiz. Lanjut ini untuk latihan lokal.</p><form id="quiz-login"><label>Email<input name="email" type="email" autocomplete="email" required></label><label>Kata sandi<input name="password" type="password" autocomplete="current-password" required></label><p id="quiz-message" role="status"></p><button type="submit" class="primary">Masuk</button></form><button id="quiz-back" class="text-button">Kembali</button></div>');
  this.find<HTMLButtonElement>('#quiz-back').onclick = () => this.leave();
  this.find<HTMLFormElement>('#quiz-login').onsubmit = event => {
   event.preventDefault(); const values = new FormData(event.currentTarget as HTMLFormElement);
   const email = String(values.get('email')), password = String(values.get('password'));
   const submit = () => void this.run(async () => { await this.api.login({ email, password }); if (!this.disposed) this.ready(); }, submit);
   submit();
  };
 }
 private ready() {
  this.show('<div class="dialog"><h2>Quiz untuk lanjut</h2><p>Jawab tiga soal dengan benar. Waktu 15 detik per soal; satu kesempatan per jam.</p><p>Hasil berlaku untuk latihan lokal.</p><p id="quiz-message" role="status"></p><button id="quiz-start" class="primary">Mulai quiz</button><button id="quiz-back" class="text-button">Kembali</button></div>');
  this.find<HTMLButtonElement>('#quiz-back').onclick = () => this.leave();
  this.find<HTMLButtonElement>('#quiz-start').onclick = () => this.start();
 }
 private start = () => void this.run(async () => {
  if (!this.sessionId) {
   const active = (await this.api.getActiveSession()).data.session;
   if (active) this.sessionId = active.sessionId;
   else {
    try { this.sessionId = (await this.api.createSession('standard', this.sessionKey)).data.sessionId; }
    catch (error) {
     if (!(error instanceof ApiClientError) || error.status !== 409) throw error;
     this.sessionId = (await this.api.getActiveSession()).data.session?.sessionId ?? null;
     if (!this.sessionId) throw error;
    }
   }
  }
  this.attempt = (await this.api.startContinueQuiz(this.sessionId, this.startKey)).data;
  if (!this.disposed) this.renderAttempt();
 }, this.start);
 private renderAttempt() {
  if (!this.attempt || this.disposed) return;
  if (this.timer) clearInterval(this.timer);
  if (this.attempt.status === 'passed') { if (this.busy) this.pendingConsume = true; else this.consume(); return; }
  if (this.attempt.status !== 'open' || !this.attempt.question) {
   this.show('<div class="dialog"><h2>Quiz selesai</h2><p id="quiz-result"></p><button id="quiz-back" class="primary">Kembali</button></div>');
   this.find<HTMLElement>('#quiz-result').textContent = this.attempt.status === 'expired' ? 'Waktu habis. Kamu dapat memulai ulang permainan.' : 'Jawaban belum tepat. Kamu dapat memulai ulang permainan.';
   this.find<HTMLButtonElement>('#quiz-back').onclick = () => this.leave(); return;
  }
  this.show('<div class="dialog quiz-dialog"><h2>Quiz untuk lanjut</h2><p id="quiz-progress"></p><p id="quiz-timer" role="timer"></p><p id="quiz-question"></p><div id="quiz-options"></div><p id="quiz-message" role="status"></p><button id="quiz-back" class="text-button">Kembali</button></div>');
  const current = this.attempt;
  this.find<HTMLElement>('#quiz-progress').textContent = `Soal ${current.questionIndex + 1} dari ${current.requiredCorrect}`;
  this.find<HTMLElement>('#quiz-question').textContent = current.question!.prompt;
  const options = this.find<HTMLElement>('#quiz-options');
  current.question!.options.forEach((option, index) => {
   const button = document.createElement('button'); button.className = 'secondary'; button.textContent = option;
   button.onclick = () => { this.answer = { index: current.questionIndex, option: index as QuizOptionIndex, key: crypto.randomUUID() }; this.submitAnswer(); };
   options.append(button);
  });
  this.find<HTMLButtonElement>('#quiz-back').onclick = () => this.leave();
  const updateTimer = () => { const el = this.root.querySelector<HTMLElement>('#quiz-timer'); if (el) el.textContent = `Sisa waktu: ${Math.max(0, Math.ceil((Date.parse(current.expiresAt) - Date.now()) / 1000))} detik`; };
  updateTimer(); this.timer = setInterval(updateTimer, 250);
 }
 private submitAnswer = () => void this.run(async () => {
  if (!this.sessionId || !this.attempt || !this.answer) return;
  this.attempt = (await this.api.answerContinueQuiz(this.sessionId, this.attempt.attemptId, this.answer.index, this.answer.option, this.answer.key)).data;
  this.answer = null; if (!this.disposed) this.renderAttempt();
 }, this.submitAnswer);
 private consume = () => void this.run(async () => {
  if (!this.sessionId || !this.attempt) return;
  const receipt = (await this.api.consumeContinueQuiz(this.sessionId, this.attempt.attemptId, this.consumeKey)).data;
  if (!this.disposed && receipt.consumed && receipt.attemptId === this.attempt.attemptId) {
   if (this.resume()) this.dispose();
   else throw new Error('Permainan tidak dapat dilanjutkan.');
  }
 }, this.consume);
}
