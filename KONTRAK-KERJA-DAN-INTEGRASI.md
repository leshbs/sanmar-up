# Kontrak Kerja dan Integrasi Tim — SANMAR UP!

**Versi:** 0.1, rancangan untuk disepakati tim  
**Acuan:** [SANMAR UP PRD.md](SANMAR%20UP%20PRD.md), versi 1.0  
**Cakupan:** kesepakatan teknis dan cara kerja lima developer, bukan kontrak hukum atau ketenagakerjaan.

**Adendum produk yang disepakati:** [Keputusan produk dan integrasi](docs/KEPUTUSAN-PRODUK.md) memperbarui target P0–P2, termasuk board 10 sel, collapse parsial, replay server dan skor kompetitif pending sampai replay lolos. Jika uraian lama di bawah berbeda, ikuti adendum untuk target produk; implementasi dan perubahan API/schema masih harus diselesaikan serta direview. Jangan menganggap fitur tersebut sudah tersedia hanya karena tercantum di adendum.

Daftar tugas per developer: [Jobdesk dan To-do List](JOBDESK-DAN-TODO.md).

Dokumen ini menetapkan bahasa bersama agar pekerjaan dapat berjalan paralel. Aturan yang disebut **PRD final** mengikuti keputusan PRD; aturan **usulan awal** adalah titik mulai yang dapat diubah melalui proses perubahan kontrak. Tidak ada konfigurasi yang dianggap sudah diterapkan pada GitHub atau server hanya karena ditulis di sini.

## 1. Prinsip dan prioritas

1. Urutan prioritas produk tetap P0 → P1 → P2 sesuai PRD. Pekerjaan di fase berikutnya boleh dimulai paralel dengan mock, tetapi tidak menjadi syarat penerimaan P0.
2. Kode suatu developer bergantung pada kontrak publik, bukan implementasi internal developer lain. Kebutuhan lintas modul dijalankan dengan mock sampai implementasi siap.
3. PRD final: tujuh tetromino; rotasi 90° searah jarum jam sebelum drop; rebuild mempertahankan personal best; tampilan tower pemain lain hanya active highest chunk; chunk mengikuti current height; tidak ada simulasi fisika multiplayer secara real-time.
4. Server adalah otoritas akun, sesi online, verifikasi skor, quiz, challenge, inventori, reward dan partisipasi event. Pemeriksaan kewajaran dasar **tidak menjamin** hasil bebas manipulasi.
5. Usulan awal: rolling 24 jam, seven-bag, retensi bagian tower yang masih valid setelah collapse, dan nilai tuning terpusat. Hal tersebut belum menjadi keputusan final produk.
6. Bila PRD dan dokumen ini bertentangan, PRD final menang. Untuk rekomendasi atau hal terbuka, catat keputusan tim sebelum rilis. Perubahan antarmuka mengikuti bagian 14.

## 2. Kepemilikan dan batas pekerjaan

| Area/deliverable | Pemilik utama | Konsumen/reviewer lintas tim | Batas |
| --- | --- | --- | --- |
| `Block`, `PhysicsManager`, `CollisionManager`, `RotationSystem`, `DropSystem` | D1 | D2, D3 | Fisika dan status balok; tanpa skor, tampilan menu, atau akses database. |
| `Tower`, `BlockGenerator`, `ScoreSystem`, `CameraManager`, `ChunkManager`, `GameRules` | D2 | D1, D3, D4, D5 | Aturan tower dan state; memakai antarmuka fisika, tidak mengubah internal Matter secara langsung. |
| `MenuScene`, integrasi `GameScene`, `ui/`, `InputController`, `AudioManager`, PWA | D3 | D1, D2, D4, D5 | Input, render dan feedback; tidak menentukan kebenaran skor atau aturan server. |
| `auth`, `players`, `sessions`, `scores`, `leaderboard`, database, `ApiClient` inti | D4 | D2, D3, D5 | Akun dan data kompetitif inti; tidak mengimplementasikan aturan quiz/challenge. |
| `quiz`, `challenges`, `powerups`, `events`, `rewards`, `notifications`, `SocketClient` | D5 | D2, D3, D4 | Fitur kompetitif dan realtime; memakai fondasi identitas, session, dan skor D4. |

- `shared/`: pemilik isi sesuai domain; **D4 mengoordinasikan versi dan PR kontrak**, dengan review semua pemilik/konsumen yang terdampak. D4 tidak boleh mengubah kontrak fisika sendirian.
- Infrastruktur repo, CI dan konfigurasi akar: **D4 sebagai pengusul awal**, D3 membantu build client; perubahan lintas proyek direview pemilik terdampak.
- Model/migrasi Prisma: pemilik domain menyiapkan usulan; **D4 mengintegrasikan dan mereview** satu schema dan urutan migrasi. D5 tetap bertanggung jawab pada invariants data kompetitifnya. Jangan mengedit migrasi yang sudah dibagikan; buat migrasi baru.
- `GameScene.ts`: D3 pemilik integrasi; D1/D2 menyediakan API dan contoh pemakaian, tidak mengedit bersamaan tanpa koordinasi. Perubahan root/shared yang diperlukan tetap boleh diajukan melalui PR bersama.
- Satu penanggung jawab integrasi per isu/PR ditunjuk di GitHub. Penanggung jawab integrasi membantu menyatukan hasil, bukan menjadi gerbang untuk memulai pekerjaan lokal.

## 3. Struktur repo dan aturan dependensi

Usulan awal: satu repository, monorepo npm workspaces (`client`, `server`, `shared`), TypeScript strict, Phaser 3 + Matter.js, Vite, Fastify, Zod, PostgreSQL, Prisma, Redis, Docker. Versi Node dan package harus dipilih tim, ditulis di repo dan dipin sebelum CI diwajibkan; jangan mengasumsikan sudah terpasang.

```text
client/src/
  game/{scenes,entities,physics,systems,camera}/
  ui/  services/{ApiClient.ts,SocketClient.ts}  main.ts
server/src/
  modules/{auth,players,sessions,scores,leaderboard,quiz,challenges,powerups,events,rewards,notifications}/
  infrastructure/{database,redis,websocket}/  main.ts
shared/src/{types,schemas,constants,game-rules}/
docs/{adr,api}/
```

Ketergantungan yang diizinkan: `client → shared`, `server → shared`. `shared` tidak mengimpor Phaser, Matter, DOM, Fastify, Prisma, atau kode client/server. Modul server berkomunikasi melalui service/port domain; jangan membaca tabel milik modul lain langsung tanpa kesepakatan. D3 mengakses gameplay melalui facade/port D2 dan physics melalui API D1 yang diekspos facade, bukan mengatur body Matter langsung. Dependency injection atau adapter dipakai agar mock dan implementasi asli dapat saling menggantikan.

## 4. Konvensi bersama untuk data

| Hal | Kontrak v1 awal |
| --- | --- |
| Identitas | `id`, `userId`, `sessionId`, `blockId`, `challengeId`: string opaque; klien tidak menebak format. |
| JSON | `camelCase`; enum berupa string sesuai definisi; request tidak boleh mengirim field yang tidak dikenal. |
| Waktu | UTC ISO 8601, misalnya `2026-01-01T12:00:00.000Z`; server yang menentukan waktu kompetitif. Durasi API dalam `Ms`. |
| Koordinat physics | Satuan internal `worldPx`; sumbu X ke kanan, Y ke bawah. Foundation memiliki `foundationTopY` tetap. Ukuran sel `cellSizeWorldPx` dan batas board ada di ruleset. |
| Tinggi | `heightM` adalah meter virtual non-negatif; `max(0, (foundationTopY - highestY) / worldPxPerMeter)`. Semua DTO tinggi dalam meter, tidak mencampurkan pixel. Pembulatan hanya untuk tampilan. |
| Posisi balok | Anchor adalah pusat geometris bounding box bentuk pada orientasi awal; transformasi collider dan gambar memakai anchor yang sama. Jika pusat massa Matter berbeda, adapter harus mengonversinya. |
| Rotasi | `rotationDeg` pada snapshot adalah derajat searah jarum jam dalam `[0, 360)`; bukan radian. Balok bebas setelah drop boleh memiliki sudut non-kelipatan 90°. |
| Angka | Semua angka JSON harus finite dan dalam batas ruleset. Server menolak `NaN`, infinity, nilai negatif yang tidak valid, dan payload terlalu besar. |
| Versi | `apiVersion: 1`, `rulesetId`, dan `rulesetVersion` eksplisit. Aturan dan parameter sesi dibekukan ketika sesi dibuat. |
| Opsional vs kosong | Field yang memang opsional dihilangkan; `null` hanya bila disebut eksplisit. Array kosong berarti tidak ada item. |

Usulan bentuk dasar, direpresentasikan sebagai koordinat sel di lokal, sumbu Y ke bawah (ukuran 1 sel):

```ts
type BlockType = 'I' | 'O' | 'T' | 'L' | 'J' | 'S' | 'Z';
const SHAPE_CELLS: Record<BlockType, readonly (readonly [number, number])[]> = {
  I: [[0,0],[1,0],[2,0],[3,0]], O: [[0,0],[1,0],[0,1],[1,1]],
  T: [[0,0],[1,0],[2,0],[1,1]], L: [[0,0],[0,1],[1,1],[2,1]],
  J: [[2,0],[0,1],[1,1],[2,1]], S: [[1,0],[2,0],[0,1],[1,1]],
  Z: [[0,0],[1,0],[1,1],[2,1]],
};
```

Definisi menjadi sumber tunggal geometri dan preview. D1 mengonversi sel menjadi compound body dengan distribusi massa dan collider yang sesuai; D3 tidak membuat geometri yang berbeda. Identitas bentuk dan posisinya tidak berubah selama sesi.

## 5. Kontrak D1 ↔ D2 ↔ D3: physics dan gameplay

Berikut **permukaan publik usulan** untuk disalin ke `shared/src/types/`; nama file internal dan kelas bebas sepanjang perilaku sama. Nilai konfigurasi harus disediakan melalui ruleset, bukan disisipkan di UI.

```ts
type BlockPhase = 'aiming' | 'falling' | 'settled' | 'removed';
type PhysicsBlock = {
  id: string; type: BlockType; phase: BlockPhase;
  xWorldPx: number; yWorldPx: number; rotationDeg: number;
  topYWorldPx: number; // batas atas collider gabungan pada orientasi saat ini
  linearSpeedWorldPxPerSec: number; angularSpeedDegPerSec: number;
};
type PhysicsResult = { ok: true } | {
  ok: false; reason: 'INVALID_STATE' | 'OUT_OF_BOUNDS' | 'OVERLAP' | 'NOT_FOUND';
};
type ContactEdge = { a: string; b: string }; // block ID atau ID khusus 'foundation'
interface PhysicsPort {
  createAimingBlock(id: string, type: BlockType, xWorldPx: number, yWorldPx: number): PhysicsResult;
  moveAimingBlock(id: string, xWorldPx: number): PhysicsResult;
  rotateClockwise90(id: string): PhysicsResult;
  drop(id: string): PhysicsResult;
  step(fixedDeltaMs: number): void;
  getBlocks(): readonly PhysicsBlock[];
  getContactEdges(): readonly ContactEdge[];
  removeBlocks(ids: readonly string[]): void;
  reset(): void;
}
type GameplayState = 'ready' | 'aiming' | 'falling' | 'settling' | 'rebuilding' | 'paused';
type TowerView = {
  state: GameplayState; currentHeightM: number; localPersonalBestM: number;
  verifiedPersonalBestM: number | null; activeBlock: PhysicsBlock | null;
  nextBlock: BlockType; blockCount: number; activeChunkIndex: number | null;
};
type AuthorizedEffect = { effectId: string; kind: string; parameters: unknown;
  durationMs: number; expiresAt: string };
type EffectResult = 'APPLIED' | 'ALREADY_APPLIED' | 'EXPIRED' | 'INVALID_STATE' | 'UNSUPPORTED';
interface GameplayPort {
  getView(): TowerView;
  moveTo(xWorldPx: number): PhysicsResult;
  rotate(): PhysicsResult;
  drop(): PhysicsResult;
  pause(): void;
  resume(): void;
  rebuild(): void;
  getSnapshotInput(): TowerSnapshotInput;
  applyAuthorizedEffect(effect: AuthorizedEffect): EffectResult;
  subscribe(listener: (view: TowerView) => void): () => void;
}
```

**Semantik:**

- D1 membuat body dan mengelola collision; D2 satu-satunya pemilik tick simulasi dan memanggil `step` dengan langkah tetap; D3 tidak menjalankan Matter tambahan. Adapter Phaser/Matter harus menonaktifkan salah satu jalur update otomatis agar tidak double-step. Rendering boleh memakai interpolasi terpisah. Pause menghentikan waktu simulasi, bukan sekadar menyembunyikan UI.
- Satu active block dalam `aiming`; spawn valid → gerak horizontal/rotasi → `drop` sekali → `falling` → `settling` → block berikutnya. Perintah ganda atau pada state salah mengembalikan `INVALID_STATE`. Preview bukan body aktif. D2 mengatur transisi dan pemunculan; D1 melaporkan data, bukan memulai block baru sendiri.
- Setiap rotasi mencoba tepat +90° pada anchor. Jika hasil overlap collider atau melanggar board, tolak tanpa mengubah posisi/rotasi. Tidak ada wall kick otomatis dalam usulan awal. Gerak juga divalidasi sebelum diterapkan. `drop` mengunci gerak dan rotasi.
- D1 menyediakan graf kontak fisik pada tick; D2 menentukan komponen yang terhubung ke foundation, mengecualikan objek yang keluar area atau belum memenuhi syarat stabil. Ambang kecepatan, jarak/toleransi kontak, durasi stabil, batas waktu, dan aturan balok keluar board adalah konfigurasi yang perlu diuji. Jika melewati batas waktu settling, jangan diam-diam mencatat skor; pindah ke penanganan gagal/rebuild yang dapat ditunjukkan UI.
- Skor diambil dari `topYWorldPx` collider **blok valid yang terhubung ke foundation** setelah stabil, bukan pusat blok atau active block. `currentHeightM` boleh turun; `localPersonalBestM` hanya naik untuk hasil lokal valid; `verifiedPersonalBestM` berasal dari server dan dapat `null`.
- Deteksi collapse/kelayakan rebuild dimiliki D2, berdasarkan data D1; rebuild mempertahankan bagian yang masih valid sebagai usulan awal. Reset fisik, jika dipilih, tidak menghapus personal best. D2 mendefinisikan dan menguji kebijakan untuk objek lepas dan kondisi tanpa struktur.
- Generator D2 menggunakan seed yang diberikan server untuk sesi online; usulan seven-bag memuat satu dari tiap bentuk per bag. Algoritme PRNG, encoding seed, urutan shuffle, dan test vector harus ditulis dan dipin pada ruleset sebelum replay/validasi dipakai. Offline memakai seed lokal dan tidak menghasilkan skor terverifikasi.
- Kamera D2 membaca tinggi/posisi tower; D3 menghubungkan viewport dan rendering. Culling hanya menghilangkan render, bukan body yang masih menjadi penopang. `subscribe` mengirim state terbaru setelah perubahan; fungsi hasilnya berhenti berlangganan. Perubahan UI tidak memodifikasi state secara langsung.

## 6. Chunk dan snapshot tower

`chunkHeightM` merupakan konfigurasi positif pada ruleset. Usulan indeks untuk tinggi positif adalah `max(0, ceil(currentHeightM / chunkHeightM) - 1)`; jadi batas tepat 100 m masih berada di chunk 0 jika ukuran 100 m. Untuk tinggi 0 tanpa struktur valid, `activeChunk` adalah `null` dan status `rebuilding`. Implementasi dan server harus memakai fungsi bersama yang sama.

```ts
type ChunkBlock = {
  id: string; type: BlockType;
  xWorldPx: number; yFromChunkBottomWorldPx: number; rotationDeg: number;
};
type TowerSnapshot = {
  userId: string; sessionId: string; rulesetId: string; rulesetVersion: string;
  currentHeightM: number; totalBlockCount: number; revision: number;
  activeChunk: null | {
    chunkIndex: number; startHeightM: number; endHeightM: number; blocks: ChunkBlock[];
  };
  updatedAt: string;
};
type TowerSnapshotInput = Omit<TowerSnapshot, 'userId' | 'sessionId' | 'revision' | 'updatedAt'> & {
  clientRevision: number;
};
```

- `xWorldPx` memakai origin board yang sama; `yFromChunkBottomWorldPx` bernilai positif ke atas dari batas bawah chunk. Render mengonversi sumbu Y; skala diberikan oleh ruleset. Server memvalidasi indeks, bounds, bentuk, jumlah blok, ukuran payload, owner sesi, dan revisi; batas konkret dipin di konfigurasi, bukan dipercaya dari klien.
- Sertakan hanya block valid yang collider-nya beririsan dengan interval chunk aktif; block yang melintasi batas cukup sekali dalam snapshot. `totalBlockCount` adalah jumlah block valid di seluruh tower, bukan panjang array snapshot. Tower pemain lain dirender dari data ini tanpa body physics lokal.
- D2 membuat snapshot current height, termasuk saat naik, turun/collapse, atau kosong, dengan `clientRevision` bilangan bulat yang naik pada setiap perubahan dalam sesi. D4 menolak `clientRevision` lama per sesi, menyimpan snapshot atomik, dan menetapkan `revision` server yang terus naik per user lintas sesi. Server menentukan `userId`, `sessionId` dan `updatedAt`; retry idempoten mengembalikan respons semula. D5 mengirim notifikasi perubahan ke viewer yang berhak. UI mengambil ulang bila menerima event/revisi baru. Snapshot bersifat tampilan; pengiriman snapshot tidak memverifikasi skor atau membuktikan bangunan benar.

## 7. Kontrak HTTP v1

Prefix `/api`; semua body JSON UTF-8. API, contoh di bawah, dan schema Zod di `shared`/dokumen OpenAPI harus berubah dalam PR kontrak yang sama. Kolom **respons** adalah payload dalam `data`, bukan envelope lengkap. Tanda `?` berarti field boleh tidak ada; string `null` disebut eksplisit. D4 memiliki endpoint inti; D5 endpoint kompetitif. D3 mengonsumsi melalui adapter, tidak menyusun URL atau parse error tersebar di UI.

```ts
type ApiSuccess<T> = { data: T; meta: { requestId: string; apiVersion: 1 } };
type ApiFailure = { error: { code: string; message: string; details?: unknown };
  meta: { requestId: string; apiVersion: 1 } };
type ScoreStatus = 'pending' | 'verified' | 'rejected';
type ScoreDto = { id: string; sessionId: string; heightM: number; achievedAt: string;
  status: ScoreStatus; verifiedAt: string | null; rejectionCode: string | null };
type LeaderboardEntry = { rank: number; userId: string; username: string;
  avatarUrl: string | null; scoreHeightM: number; scoreAchievedAt: string;
  currentHeightM: number; activeChunkIndex: number | null };
type Page<T> = { items: T[]; nextCursor: string | null };
```

| Method/path | Request utama | Respons `data` dan perilaku |
| --- | --- | --- |
| `POST /auth/register` | `{username,email,password}` | `{userId}`; buat akun, jangan mengembalikan password/hash. |
| `POST /auth/login` | `{email,password}` | `{accessToken,expiresAt,userId}`; refresh token via cookie HttpOnly Secure SameSite sesuai deployment. |
| `POST /auth/refresh` | cookie refresh | `{accessToken,expiresAt,userId}`; rotasi token. |
| `POST /auth/logout` | cookie refresh | `{loggedOut:true}`; cabut sesi refresh. |
| `GET /player/profile` | bearer | `{userId,username,avatarUrl,verifiedPersonalBestM}`; nilai best dapat `null`. |
| `POST /game/sessions` | `{rulesetId}` | `{sessionId,seed,rulesetId,rulesetVersion,config,startedAt}`. Server mengunci versi/konfigurasi dan owner; usulan satu sesi online aktif per user, konflik 409. |
| `GET /game/sessions/active` | bearer | `{session: {sessionId,rulesetId,rulesetVersion,startedAt,acceptedThroughSeq} \| null}` untuk menemukan sesi yang masih aktif. |
| `POST /game/sessions/:id/finish` | `{lastActionSeq}` | `{sessionId,status:'finished',finishedAt}`; idempoten, cegah aksi lanjutan. |
| `POST /game/sessions/:id/actions` | `{actions:[{seq,tick,kind,payload}]}` | `{acceptedThroughSeq}`; input berurutan, ukuran batch dibatasi. Jenis/payload dipin dalam ruleset dan schema sebelum online diaktifkan. |
| `POST /scores` | `{sessionId,heightM,achievedAtTick,lastActionSeq}` | `ScoreDto` dengan status awal `pending`; server menentukan `achievedAt` dan memverifikasi, tidak percaya timestamp/tinggi dari client. |
| `GET /scores/:id` | bearer | `ScoreDto` milik pemanggil, termasuk hasil verifikasi. |
| `GET /scores?sessionId=…&cursor=…&limit=…` | bearer | `Page<ScoreDto>` milik pemanggil, termasuk status terbaru; untuk pemulihan setelah reconnect. |
| `GET /leaderboard/global?window=all_time\|24h&rulesetId=…&cursor=…&limit=…` | bearer; cursor opaque | `Page<LeaderboardEntry>`; hanya skor verified. |
| `GET /leaderboard/me?window=all_time\|24h&rulesetId=…` | bearer | `{entry: LeaderboardEntry \| null}`. |
| `PUT /game/sessions/:id/tower` | `TowerSnapshotInput` | `{revision,updatedAt}`; hanya owner sesi aktif, `clientRevision` harus lebih baru. |
| `GET /player/:id/tower` | bearer | `{snapshot: TowerSnapshot \| null}`; jika ada, hanya active chunk. |
| `POST /quiz/attempts` | `{category?}` (opsional) | `{attemptId,questionId,question,choices:[{id,text}],expiresAt}`; tepat 4 pilihan, tanpa jawaban benar. |
| `POST /quiz/attempts/:id/answer` | `{optionIndex:0\|1\|2\|3}` | `{attemptId,status,correct,correctOptionIndex,answeredAt,challengeToken,challengeTokenExpiresAt}`; token dan expiry `null` jika jawaban salah. Attempt kedaluwarsa → `410 EXPIRED`, attempt yang sudah dijawab → `409 CONFLICT`. |
| `POST /challenges` | `{token,targetUserId}` | `ChallengeDto`; server memastikan token terikat owner dan hanya dipakai sekali. Body memakai `token` (bukan `challengeToken`) karena kontrak menandai field bernama `challengeToken` untuk token keluaran, bukan masukan. |
| `GET /challenges/inbox?cursor=…&limit=…` | bearer | `Page<ChallengeDto>` untuk penerima. |
| `POST /challenges/:id/ack` | `{outcome:'applied'\|'declined'}` | `ChallengeDto`; idempoten; otorisasi penerima dan status kedaluwarsa diperiksa. |
| `GET /powerups/inventory` | bearer | `{items:[{powerupId,quantity}]}`. |
| `POST /powerups/use` | `{powerupId,sessionId}` | `{activationId,effect,expiresAt}`; inventori/cooldown ditransaksikan server. |
| `GET /events/active` | bearer | `{items: EventDto[]}`; konfigurasi publik dan ruleset yang diizinkan. |
| `GET /rewards` | bearer | `{items:[{rewardId,status}]}`. |
| `POST /rewards/:id/claim` | body `{}` | `{rewardId,status:'claimed'}`; idempoten. |
| `POST /realtime/ticket` | bearer | `{ticket,expiresAt}`; tiket sekali pakai dan berumur pendek untuk handshake WebSocket. |

`ChallengeDto = {challengeId, senderUserId, targetUserId, status, effect, expiresAt}`; status awal `pending`, terminal `applied`, `declined`, atau `expired`. `effect` memakai `AuthorizedEffect` dari bagian 5; kind, parameter Zod per kind, stacking, durasi dan konfigurasi harus disepakati D2/D5 di `shared` sebelum fitur diaktifkan. `EventDto = {eventId, name, startsAt, endsAt, rulesetId, rulesetVersion}`; event yang mengubah gameplay memakai ruleset dan leaderboard terpisah. Semua endpoint selain register/login/refresh memerlukan bearer kecuali dokumentasi endpoint eksplisit menyatakan lain.

PRD menyarankan `GET /quiz/question`; usulan `POST /quiz/attempts` di atas sengaja digunakan karena membuat attempt dan memulai waktu, sehingga tidak aman diperlakukan sebagai pembacaan yang dapat di-cache atau diulang browser. Perubahan endpoint usulan ini perlu disepakati pada PR kontrak.

**Keputusan kontrak yang perlu direview (D5, PR kontrak):**

- `POST /quiz/attempts` menerima body opsional `{category?}` (bukan `{targetUserId}`); target dipilih di langkah challenge. Ini menghindari attempt aktif yang terbuang bila rencana perubahan target.
- `POST /quiz/attempts/:id/answer` menggantikan `POST /quiz/answer` supaya attempt id ada di path dan respons memuat `correctOptionIndex` (jawaban baru dibuka setelah dijawab).
- `POST /challenges` menerima `{token,targetUserId}` dan mengembalikan `ChallengeDto` lengkap; `/ack` juga mengembalikan `ChallengeDto`, bukan `{challengeId,status}` saja, karena `applied` menstempel `effect.startsAt`/`effect.expiresAt` yang dibutuhkan D2/D3.
- `ChallengeDto` memakai objek `sender`/`target` (`{userId,username}`) daripada `senderUserId`/`targetUserId` datar, mengikuti bentuk yang sudah dipublikasikan di `@sanmar/shared` dan fixture, agar UI tidak perlu request tambahan untuk nama.
- Tambahan read-only `GET /quiz/attempts/:id` dan `GET /challenges/:id` untuk pemulihan setelah reconnect.

**Contoh respons:**

```json
{"data":{"entry":null},"meta":{"requestId":"req-123","apiVersion":1}}
```

**Error:** `400 VALIDATION_ERROR`, `401 UNAUTHENTICATED`, `403 FORBIDDEN`, `404 NOT_FOUND`, `409 CONFLICT` (termasuk stale revision dan state), `410 EXPIRED`, `429 RATE_LIMITED`, `500 INTERNAL_ERROR`. `details` tidak boleh berisi password, token, jawaban quiz, stack trace, atau data privat. Tambahkan `Retry-After` pada 429 bila tersedia. Klien menampilkan pesan aman dan dapat memakai `requestId` saat melapor.

**Idempotensi:** operasi bisnis yang mengubah state (`sessions`, `actions`, `scores`, `tower`, `quiz`, `challenges`, `powerups`, dan `rewards`) memakai header `Idempotency-Key` acak per niat pengguna; retry permintaan yang sama memakai key dan body sama. Server menyimpan hasil secara atomik per user + route + key; body berbeda dengan key yang sama menghasilkan 409. Retensi minimal durasi retry yang didokumentasikan server. Urutan actions juga deduplikasi per `(sessionId, seq)`; konflik payload pada seq yang sama ditolak. Proses harus aman saat request paralel, bukan hanya pemeriksaan di memori. Login/refresh/logout memiliki aturan retry dan rotasi token tersendiri yang harus didokumentasikan D4.

**Keamanan:** HTTPS/WSS di deployment, hash password dengan algoritme password hashing yang sesuai, input validation, rate limit, kontrol kepemilikan, token pendek dan refresh yang dapat dicabut. Cookie lintas situs memerlukan konfigurasi CORS/CSRF yang sesuai dan pengujian; jangan menyimpan refresh token di localStorage. Secret dan `.env` tidak boleh masuk Git. Tentukan batas request, batch dan snapshot serta masa retensi log sebelum deployment.

## 8. Definisi skor, sesi dan leaderboard

- Sesi online: `active → finished` atau `expired`; hanya server yang membuat seed dan timestamp. Usulan awal satu sesi aktif per user menghindari dua klien saling menimpa snapshot; sesi harus diakhiri atau kedaluwarsa sebelum sesi baru. `GET /game/sessions/active` menemukan sesi macet untuk diakhiri; snapshot highest chunk tidak cukup untuk memulihkan seluruh simulasi setelah reload. Satu sesi menghasilkan banyak `ScoreDto`: kirim satu kandidat untuk setiap balok yang selesai stabil dan menghasilkan tower valid, termasuk hasil yang lebih rendah dari best; retry kandidat sama menggunakan idempotency key sama. Riwayat ini diperlukan untuk rolling 24 jam. Usulan awal: `achievedAt` adalah waktu server pertama kali menerima submission yang valid secara format selama sesi aktif, bukan waktu client; submission yang tertunda akan mulai dihitung pada waktu diterima. `achievedAtTick` membantu memeriksa urutan, bukan membuktikan waktu nyata. Perubahan kebijakan waktu memerlukan keputusan produk dan perubahan kontrak.
- Skor bergerak `pending → verified | rejected`. Klien tidak boleh memperlakukan pending sebagai verified. Server memeriksa owner/sesi, urutan input, versi ruleset, batas dan kewajaran waktu/tinggi/kecepatan pertumbuhan; tentukan ambang dalam ruleset yang diuji. Log input tidak otomatis membuktikan simulasi benar; replay server dan verifikasi lebih kuat adalah pekerjaan lanjutan.
- `localPersonalBestM` dapat ditampilkan segera dengan label lokal/belum diverifikasi. `verifiedPersonalBestM` dan leaderboard hanya berdasarkan skor verified. Personal best verified tidak turun karena collapse/challenge. Server menolak/memisahkan skor event dengan ruleset berbeda.
- Usulan `all_time`: skor verified tertinggi tiap pemain untuk ruleset standar. Usulan `24h`: skor verified tertinggi tiap pemain dengan `achievedAt` pada `(serverNow - 24h, serverNow]`; jika kedaluwarsa pilih skor valid berikutnya. Urutan: tinggi menurun, `achievedAt` lebih awal dahulu, lalu `userId` menaik sebagai tie-break deterministik. Hitung rank dan cursor dengan aturan yang sama; perubahan selama pagination boleh menyebabkan daftar bergeser dan perlu refresh.
- `scoreHeightM` adalah nilai yang menentukan ranking; `currentHeightM` dan `activeChunkIndex` adalah keadaan snapshot terkini, bisa lebih rendah, berbeda sesi, kosong, atau terlambat. Bila snapshot belum ada, API perlu mengembalikan `currentHeightM: 0`, `activeChunkIndex: null`. Jangan menyamakan personal best dengan current height.
- Offline P0 boleh berjalan tanpa server; data lokal bersifat lokal. Mekanisme sinkronisasi offline dan klaim skor online tidak diasumsikan tersedia sampai diverifikasi dan disepakati.

## 9. Kontrak realtime dan efek kompetitif

Gunakan WebSocket melalui WSS. Browser meminta tiket dengan bearer, membuka koneksi, lalu mengirim `{type:'auth',ticket}` sebagai pesan pertama dalam batas waktu server. Jangan menaruh token/tiket di URL. Server memvalidasi origin dan tiket, membatasi laju/ukuran, dan mengirim hanya data yang berhak diterima. Bentuk awal pesan server:

```ts
type SocketEvent<T> = {
  eventId: string; type: string; apiVersion: 1; occurredAt: string; data: T;
};
```

| `type` server → client | `data` | Penerima dan tindakan |
| --- | --- | --- |
| `leaderboard:update` | `{window,rulesetId}` | Subscriber yang berhak membatalkan cache dan fetch ulang. |
| `score:new_record` | `{scoreId}` | Pemilik fetch `GET /scores/:id`; event bukan bukti skor verified. |
| `challenge:received` | `{challengeId}` | Penerima mengambil inbox. |
| `challenge:resolved` | `{challengeId,status}` | Pengirim/penerima yang berhak memperbarui status. |
| `tower:chunk_update` | `{userId,revision}` | Viewer yang berhak mengambil snapshot jika revisi lebih baru. |
| `event:started`, `event:ended` | `{eventId}` | Subscriber mengambil daftar event. |
| `reward:unlocked` | `{rewardId}` | Pemilik mengambil reward. |

Subscription protocol dan izin viewer harus didefinisikan D4/D5 dalam schema sebelum rollout; jangan broadcast data privat. Reconnect menggunakan backoff berjitter, meminta tiket baru, lalu mengambil ulang profile, daftar scores untuk sesi terkait, inbox, inventory, event dan snapshot yang sedang dilihat. Event merupakan invalidasi/pemberitahuan, bukan pengganti penyimpanan. Event bisa duplikat atau terlewat; deduplikasi berdasarkan `eventId`, dan sumber kebenaran tetap HTTP/database. Tidak ada klaim exactly-once.

Challenge server memeriksa target, jawaban, token, cooldown, limit, shield, expiry, stacking dan status dengan transaksi/locking yang sesuai. Target offline mengambil inbox setelah reconnect. D2 menerapkan hanya effect server-authorized pada state/sesi yang relevan, tidak menyentuh personal best/skor verified; D3 menampilkan status. Klien menyimpan ID effect yang telah diterapkan untuk mengurangi duplikasi dan mengirim ack idempoten. Karena client bisa crash/manipulasi sebelum ack, penerapan tepat sekali dan validasi fisik efek tidak dijamin oleh desain awal; aturan pemulihan dan konsekuensi skor perlu diputuskan sebelum rilis kompetitif.

## 10. Mulai paralel tanpa menunggu

1. **Hari pertama: kontrak minimum.** D4 membuka PR skeleton workspace/shared dan CI dasar; D1/D2/D3/D5 mereview tipe masing-masing. Selama PR belum merge, tiap developer memakai fixture lokal yang mengikuti dokumen ini dan menyiapkan adapter agar penggantian tidak memengaruhi domain. Jika skeleton belum ada, jangan membuat lima implementasi permanen yang saling berbeda.
2. **D1:** buat physics dengan ruleset/fixtures dan pengujian independen. Pakai `PhysicsPort` sebagai batas; demo gerak/rotasi/drop, kontak, bounds, stabilitas.
3. **D2:** bangun `GameplayPort` dengan `FakePhysicsPort` yang dapat diatur untuk kontak, jatuh, dan collapse. Kerjakan generator, height, rebuild, camera, chunks, dan efek sebagai adapter tanpa menunggu Matter.
4. **D3:** bangun scene, HUD, input dan PWA dengan `FakeGameplayPort`, `MockApiClient`, `MockSocketClient`; tampilkan kasus loading, error, offline, pending dan kosong. Gunakan fixture mobile/desktop; jangan hardcode logika skor.
5. **D4:** bangun API dengan database/test container dan seed test; validasi kontrak dengan fixture bersama. Sediakan mock HTTP sesuai tabel dan dokumentasi OpenAPI. Backend tidak perlu menunggu client untuk diuji.
6. **D5:** bangun service P2 terhadap port identitas/sesi/leaderboard dan `FakeCoreServices`, fake clock, serta fake event transport. Pastikan ownership akun dan skor tetap D4; tidak memodifikasi tabel core secara sembarang.
7. Setelah implementasi siap, ganti mock melalui konfigurasi komposisi aplikasi, bukan mengubah UI/domain. Uji gabungan D1+D2, lalu D2+D3, lalu client+D4, lalu D5. Setiap penggantian disertai contract test, fixture negatif, dan PR integrasi.

**Aturan mock:** lokasi usulan `shared/fixtures` untuk JSON contoh dan `*/test/fakes` untuk implementasi; mock mematuhi method, unit, enum, error dan perubahan versi yang sama. Fixture mencakup sukses, kosong, invalid, expired, 409 dan 429. Fake clock/seed harus eksplisit agar tes dapat diulang. Mock tidak pernah menandai skor sebagai verified dalam build produksi atau mengirim credential nyata.

## 11. Alur GitHub dan integrasi

- Buat repo GitHub dan undang semua anggota; pengaturan berikut perlu diterapkan oleh admin, belum otomatis aktif. `main` selalu dapat dibangun. Branch pendek dari `main`: `feat/d1-physics-drop`, `fix/d2-collapse-height`, `docs/shared-api-v1`; satu isu/logika per PR.
- Issue memiliki owner, label domain (`physics`, `gameplay`, `ui`, `backend`, `competitive`, `shared`), prioritas (`P0`/`P1`/`P2`), acceptance criteria, kontrak/fixture, dependensi dan bukti pengujian. Issue lain boleh memulai terhadap mock; dependensi hanya memblokir integrasi atau rilis yang memerlukannya.
- Gunakan PR template di `.github/pull_request_template.md`; tautkan issue, tulis perubahan perilaku, versi/kontrak, migrasi, test, screenshot/rekaman untuk UI, dan risiko. Tandai draft bila belum siap. Jangan merge direct ke `main`.
- Admin mengaktifkan branch protection untuk `main`: PR wajib, minimal satu approval manusia selain penulis, pemeriksaan CI wajib, dan menolak force push. Tambahkan reviewer pemilik domain; perubahan lintas kontrak memerlukan approval pemilik **dan** minimal satu konsumen terdampak (dua orang bila keduanya berbeda). Admin menambahkan CODEOWNERS setelah username GitHub diketahui; jangan memasang placeholder yang seolah aktif.
- Update branch terhadap `main`, selesaikan konflik dengan pemilik file, lalu merge setelah semua review/check lulus. Strategi awal squash merge; judul mengikuti `type(scope): ringkasan` seperti `feat(physics): add clockwise rotation`. Jangan menulis ulang history `main`.
- Bila perbaikan mendesak harus melewati proteksi, admin mencatat alasan, reviewer susulan dan issue tindak lanjut. Jangan mematikan proteksi sebagai kebiasaan.
- Template issue yang disediakan di `.github/ISSUE_TEMPLATE/` dapat dipilih setelah repo diunggah. Labels, branch protection, secrets CI, CODEOWNERS, proyek dan integrasi deployment harus dikonfigurasi terpisah di GitHub.

## 12. Format kode, konfigurasi dan dokumentasi

- TypeScript `strict`; tipe/kontrak yang dipakai lintas domain harus diekspor dari `shared`, validasi batas jaringan dengan Zod. Gunakan `PascalCase` untuk kelas/interface/type dan komponen, `camelCase` untuk variabel/fungsi/properti, `UPPER_SNAKE_CASE` untuk konstanta. Nama file kelas sesuai deliverable; folder domain `kebab-case` atau nama yang sudah ditetapkan, konsisten.
- `async` untuk I/O; error domain ditranslasikan di boundary HTTP. Jangan menelan exception atau mencatat token, password, jawaban benar, atau data pribadi. Hindari `any` tanpa alasan tertulis dalam PR.
- Formatter, linter, test runner, package manager dan versi dipilih sekali dalam PR skeleton, didokumentasikan dan dipin lockfile. Skrip akar yang harus tersedia: `npm run lint`, `npm run typecheck`, `npm run test`, `npm run build`; `npm run test:integration` harus tersedia saat dependensi integrasi disiapkan. CI harus menjalankan skrip nyata yang ada, bukan sekadar melaporkan sukses.
- Sertakan `.env.example` tanpa secret dan README yang menjelaskan instalasi, dependency versions, menjalankan client/server/PostgreSQL/Redis, migrasi, seed pengujian, mock mode, test dan troubleshooting. Setiap konfigurasi baru wajib didokumentasikan beserta default aman dan satuannya.
- Tipe lintas jaringan disertai schema, contoh sukses/error dan versioning. Jangan ekspor tipe Prisma atau objek Matter sebagai DTO. Keputusan arsitektur yang mengubah batas, data, atau perilaku PRD dicatat sebagai `docs/adr/NNNN-judul.md`: konteks, pilihan, keputusan, konsekuensi, pemilik, tanggal, status.

## 13. Pengujian dan definition of done

| Pemilik | Minimum bukti sebelum PR siap |
| --- | --- |
| D1 | Tujuh geometri/collider cocok; empat putaran kembali ke awal; rotasi overlap/batas ditolak; drop sekali; collision foundation/balok; fixed step dan stabilisasi dalam toleransi; objek luar area ditangani. |
| D2 | Seed/bag test vector; tinggi berbasis bounds dan konektivitas; current turun sementara best tetap; collapse/rebuild; batas chunk tepat dan turun; kamera/culling tidak menghapus penopang; tes dengan fake physics. |
| D3 | Kontrol touch dan keyboard, input ganda, pause/rebuild; HUD local vs verified; keadaan loading/error/offline/pending; viewport kecil/portrait dan desktop; screenshot atau rekaman serta perangkat/browser yang diuji. |
| D4 | Otorisasi owner, validasi/error, sesi dan score pending/verified/rejected, idempotensi konkuren; rolling 24 jam di batas waktu dan fallback skor; tie-break, pagination, snapshot revision, migrasi dan API contract test. |
| D5 | Jawaban tidak bocor, expiry/limit/cooldown/shield, token sekali pakai, transaksi inventori/reward, challenge offline/duplikat, reconnect dan otorisasi event; aturan event terpisah; fake clock dan uji konkuren. |

**Selesai untuk setiap PR:** acceptance criteria issue terpenuhi; contract tests dan test relevan lulus; lint/typecheck/build/CI lulus; log dan secret aman; dokumentasi/fixture/migrasi diperbarui bila berubah; reviewer lintas domain menyetujui; tidak ada perubahan kontrak diam-diam. Catat pengujian manual yang belum dilakukan sebagai batasan, bukan klaim lulus.

**Gerbang integrasi:**

- **P0:** D1+D2+D3 memainkan satu sesi lokal: tujuh bentuk, gerak/rotasi/drop, stabilisasi, perhitungan tinggi, kamera, pause, collapse/rebuild, best lokal tetap, input mobile; tidak membutuhkan backend.
- **P1:** register/login → sesi ber-seed → beberapa skor pending → verifikasi → leaderboard global/24 jam → current height turun tanpa menurunkan best → active chunk turun dan preview sesuai; pengujian DB/Redis dan otorisasi dua akun.
- **P2:** dua akun menjalankan leaderboard → snapshot → quiz → challenge → inbox offline/reconnect → effect sementara → ack, termasuk retry/expiry/shield; power-up/event/reward dan pemisahan ruleset diuji. Lakukan pemeriksaan keamanan sebelum akses publik.
- Setelah prototype, tetapkan target performa dan matriks browser/perangkat dari hasil pengukuran; PRD tidak menetapkan angka. Jangan menyatakan dukungan iOS/Android/PWA atau fair-play penuh sebelum diuji.

## 14. Perubahan kontrak dan penyelesaian konflik

1. Buat issue **Contract change** dengan alasan, produsen/konsumen, contoh sebelum/sesudah, dampak state/data/migrasi, test, rencana kompatibilitas dan rollback.
2. Ajukan PR `shared`/schema/fixture dan dokumentasi. Reviewer: pemilik domain dan konsumen terdampak. Jika perlu keputusan produk, rujuk PRD dan catat ADR/keputusan; jangan menganggap rekomendasi PRD sebagai keputusan final tanpa persetujuan tim.
3. Perubahan kompatibel (misalnya field respons opsional baru) boleh ditambahkan dalam v1 setelah konsumen diuji. Field request baru yang wajib, penghapusan/rename, perubahan makna, satuan, enum yang tidak ditoleransi, atau perilaku merupakan **breaking change**. Untuk breaking change, pertahankan adapter/versi lama selama masa migrasi yang disepakati, buat versi baru, migrasikan setiap konsumen dan catat tanggal penghentian. Tidak ada dual-support otomatis.
4. Jika tim buntu, pemilik domain menulis pilihan dan risiko dalam issue; D1 memutuskan detail fisika, D2 gameplay, D3 UX, D4 core backend, D5 kompetitif **dalam batas PRD dan kontrak yang disetujui**. Dampak lintas domain perlu kesepakatan pemilik terdampak. Keputusan yang mengubah produk/PRD memerlukan pemilik produk atau kesepakatan tim yang ditunjuk; jangan mengarang pihak penentu.
5. Jika implementasi aktual berbeda, buka issue dan perbaiki kontrak atau kode melalui proses di atas. Laporkan blocker dengan tautan issue, kontrak yang dibutuhkan dan fixture sementara; lanjutkan pekerjaan yang tidak bergantung padanya.

## 15. Keputusan terbuka sebelum implementasi/produksi

| Keputusan | Pemilik pengusul | Kapan harus selesai |
| --- | --- | --- |
| Fixed timestep, batas catch-up, toleransi stabil/kontak, collider bounds, board dan angka fisika | D1 + D2 | Sebelum menggabungkan gameplay dan physics. |
| PRNG, seed encoding, seven-bag test vector dan payload setiap jenis action | D2 + D4 | Sebelum sesi online/skor diuji end-to-end. |
| Aturan collapse, retain/reset, status gagal settling, objek lepas dan ukuran chunk | D2 + D1 | Sebelum P0 diterima; chunk sebelum P1. |
| Node/dependency versions, skrip, tool test, batas payload, token/cookie, retensi dan prosedur deploy | D4 + pemilik terdampak | Sebelum CI/lingkungan online diwajibkan. |
| Aturan verifikasi skor, ambang anomali, sumber waktu achievedAt untuk lebih dari satu skor dan kapasitas data | D4 + D2 | Sebelum leaderboard menerima skor nyata. |
| Event subscription/auth, payload effect per jenis, stacking, expiry, pemulihan saat crash dan dampak skor | D5 + D2 + D4 | Sebelum P2 diaktifkan. |
| Aturan UI, aksesibilitas, target browser/perangkat dan anggaran performa | D3 + tim | Setelah prototype diukur, sebelum rilis. |
| Model kompetisi sliding vs fixed, batas challenge, balancing, reset penuh vs parsial | Pemilik produk/tim bersama pemilik domain | Sebelum fitur terkait dinyatakan final. |

**Persetujuan kerja:** setiap developer membaca dokumen dan menuliskan persetujuan/perubahan yang diminta pada issue/PR kontrak awal. Nama akun, tanggal, reviewer dan keputusan dicatat di GitHub agar riwayat dapat diaudit.
