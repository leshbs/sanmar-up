# SANMAR UP! — Backend Core & Leaderboard (Developer 4)

Implementasi **Developer 4** dari [KONTRAK-KERJA-DAN-INTEGRASI.md](KONTRAK-KERJA-DAN-INTEGRASI.md):
akun, session online, action log, skor, leaderboard (global + rolling 24 jam),
snapshot tower, database, dan kontrak `ApiClient`.

Game: **SANMAR UP! / TOWER UP!** — stacking puzzle berbasis fisika, kompetisi
tinggi tower, quiz-slingshot, dan power-up. Backend ini memiliki domain
**core + leaderboard** (D4) serta **quiz, challenge, power-up, event, reward,
dan transport WebSocket** (D5); lihat [`docs/HANDOFF-D5.md`](docs/HANDOFF-D5.md).

> **Agent/developer berikutnya:** baca [`AGENTS.md`](AGENTS.md) dan
> [`docs/HANDOFF-D4.md`](docs/HANDOFF-D4.md) dulu. Dokumen itu merangkum status,
> keputusan, batasan, dan file map agar tidak mengulang pekerjaan yang sama.

## Status singkat

| Area | Status |
| --- | --- |
| Skeleton monorepo (`shared`, `server`, `client`), TypeScript strict | ✅ |
| Auth: register, login, refresh rotation, logout, profil, bcrypt, JWT | ✅ |
| Session: seed + ruleset dipin, satu sesi aktif per pemain | ✅ |
| Action log: batch, urutan kontigu, dedup seq, batas batch | ✅ |
| Skor: pending/verified/rejected, personal best terverifikasi | ✅ |
| Leaderboard: global + rolling 24 jam, tie-break, fallback, pagination, rank sendiri | ✅ |
| Tower snapshot: active chunk, revisi klien/server, validasi payload | ✅ |
| Idempotency-Key + replay response | ✅ (lihat batasan) |
| PostgreSQL + Prisma schema, migration, seed, adapter | ✅ siap; tes DB opsional |
| Redis | ⏳ belum dipakai runtime (schema siap) |
| Quiz + challenge (D5): attempt server-side, token sekali pakai, inbox, ack | ✅ |
| Power-up, event, reward, realtime/WebSocket (D5) | ✅ (power-up & reward masih in-memory) |
| Klien D5: `ApiClient` lengkap, `SocketClient`, efek ke gameplay D2 | ✅ |
| Tes otomatis | ✅ 71 tes backend + 78 tes klien (+ tes online) |
| DB/migration test | ⏳ butuh `DATABASE_URL` (test disiapkan) |
| OpenAPI + dokumentasi + fixtures | ✅ |

## Quick start — tanpa database

```bash
npm install
npm run dev
```

Server berjalan di `http://localhost:3000` dengan `STORE=memory` (data hilang saat
restart). Cek:

```bash
curl http://localhost:3000/api/health
```

Register + login:

```bash
curl -X POST http://localhost:3000/api/auth/register \
  -H "Content-Type: application/json" \
  -d "{\"username\":\"matthew\",\"email\":\"matthew@example.com\",\"password\":\"password123\"}"

curl -i -X POST http://localhost:3000/api/auth/login \
  -H "Content-Type: application/json" \
  -d "{\"email\":\"matthew@example.com\",\"password\":\"password123\"}"
```

Login mengembalikan `accessToken` dan cookie refresh `sanmar_rt` (HttpOnly).

### Smoke test otomatis

Dengan server berjalan di terminal lain:

```powershell
npm run smoke
```

Script `scripts/smoke.ps1` melakukan register → login → session → 5 action →
submit skor → leaderboard → profil.

## Tes

```bash
npm test
```

71 tes, memakai Fastify `inject`, `MemoryStore`, `MemoryCompetitiveStore`, dan
`FakeClock` (tanpa database; satu suite realtime memakai `ws` client ke server
HTTP lokal di port acak):

- auth: register/login/profil, rotasi refresh, deteksi reuse token, logout.
- session: satu sesi aktif, urutan action, konflik payload, gap, finish idempoten.
- skor + leaderboard: verifikasi dasar, tie-break, rolling 24 jam + fallback,
  pagination, rank sendiri, skor ditolak tidak masuk leaderboard.
- tower: active chunk, revisi stale, validasi chunk/rotasi, akses non-owner.
- idempotency: replay, body berbeda → 409, tidak ada duplikasi skor.
- kontrak: envelope, request id, 404, validasi, cookie HttpOnly.
- quiz (D5): jawaban tidak bocor, benar/salah, token sekali pakai, attempt
  kedaluwarsa, limit per jam, anti-repeat soal, kepemilikan attempt.
- challenge (D5): token sekali pakai & terikat owner, cooldown target, limit
  harian, expiry inbox, idempotensi create/ack, pagination inbox, event hanya ke
  pihak berhak, personal best tidak tersentuh, ack paralel hanya menang sekali.
- store kompetitif (D5): token challenge hanya terpakai sekali di level store,
  kuota harian ditegakkan adapter, attempt quiz tidak bisa dijawab dua kali,
  dan pelanggaran aturan dijawab `409`/`429` (bukan `500`).
- realtime (D5): tiket socket sekali pakai + kedaluwarsa, handshake lewat pesan
  `auth` pertama, event tidak bocor ke pemain lain, close code `4400`/`4401`/`4408`.
- power-up (D5): satu power-up aktif per pemain, cooldown dan kuota 24 jam per
  power-up, katalog publik konsisten dengan tipe `@sanmar/shared`.
- event & reward (D5): status reward (`locked`/`claimable`/`claimed`) dihitung
  saat dibaca, klaim idempoten, klaim per pemain, event yang sudah berakhir hilang
  dari katalog publik.

Tes klien (`npm test -w @sanmar/client`, 78 tes) mencakup efek challenge dan
power-up ke engine D2 (`test/effects-integration.test.ts`) serta handshake
socket, dedupe `eventId`, reconnect, dan close code (`test/socket-client.test.ts`).
`npm run test:online -w @sanmar/client` menguji jalur klien sungguhan ke server
`buildApp`: auth, retry idempotency, skor, leaderboard, quiz, challenge
create/ack, aktivasi power-up, event/reward, dan satu handshake WebSocket nyata.

Tes integrasi PostgreSQL (opsional, butuh DB; otomatis *skip* kalau
`DATABASE_URL` tidak di-set):

```bash
# Windows PowerShell
$env:DATABASE_URL="postgresql://sanmar:sanmar@localhost:5432/sanmar?schema=public"
npm run test:integration
```

## Mode PostgreSQL (produksi)

```bash
docker compose up -d postgres redis

cp .env.example .env
cp server/.env.example server/.env      # dipakai Prisma CLI

npm run prisma:generate
npm run prisma:deploy                   # menerapkan prisma/migrations
npm run prisma:seed                     # akun demo + 32 soal quiz (idempoten)
npm run dev                             # .env: STORE=prisma
```

`prisma:deploy` memakai migration yang sudah digenerate ke
`server/prisma/migrations/20260101000000_init/migration.sql`. Untuk membuat
migration baru saat schema berubah, gunakan `npm run prisma:migrate`.

Adapter produksi ada di `server/src/store/prisma.ts` dan
`server/src/store/prisma-competitive.ts`; keduanya memakai transaksi
serializable untuk invariant session/snapshot/quiz/challenge. Store dipilih lewat
`STORE`: `memory` (default) atau `prisma`. Mode `prisma` juga menyemai bank soal
(`QUIZ_BANK`) ke tabel `quiz_questions` saat boot; seeding bersifat idempoten.

## Endpoint yang diimplementasikan (D4)

Semua response memakai envelope `{ data, meta }` / `{ error, meta }`,
`meta.apiVersion = 1`, dan header `x-request-id`.

| Method | Path | Keterangan |
| --- | --- | --- |
| GET | `/api/health` | Liveness |
| POST | `/api/auth/register` | Buat akun |
| POST | `/api/auth/login` | Access token + refresh cookie |
| POST | `/api/auth/refresh` | Rotasi refresh token |
| POST | `/api/auth/logout` | Cabut refresh token |
| GET | `/api/player/profile` | Profil + personal best terverifikasi |
| GET | `/api/player/:id/tower` | Snapshot active chunk pemain lain |
| POST | `/api/game/sessions` | Sesi baru, seed + ruleset dipin |
| GET | `/api/game/sessions/active` | Cari sesi aktif |
| POST | `/api/game/sessions/:id/finish` | Selesaikan sesi |
| POST | `/api/game/sessions/:id/actions` | Batch action berurutan |
| PUT | `/api/game/sessions/:id/tower` | Simpan snapshot tower |
| POST | `/api/scores` | Submit kandidat skor |
| GET | `/api/scores` | Riwayat skor sendiri |
| GET | `/api/scores/:id` | Detail skor sendiri |
| GET | `/api/leaderboard/global` | Global / rolling 24 jam |
| GET | `/api/leaderboard/me` | Rank sendiri |

Spesifikasi lengkap: [`docs/api/openapi.yaml`](docs/api/openapi.yaml).
Kontrak `ApiClient` untuk D3/D5: [`client/src/services/ApiClient.ts`](client/src/services/ApiClient.ts)
dan tipe/schema bersama di `shared/src/`.

## Struktur

```text
shared/src/          types, Zod schemas, ruleset & chunk helpers, limits
server/src/
  modules/           auth, players, sessions, scores, leaderboard
  store/             Store port + MemoryStore + PrismaStore
  auth/               password, JWT, refresh rotation, cookie
  http.ts            envelope, parse, idempotency, cursor
server/prisma/       schema, migrations, seed
client/src/services/ HttpApiClient (kontrak untuk D3)
docs/api/            OpenAPI
docs/adr/            keputusan arsitektur
scripts/             smoke test PowerShell
```

## Kontrak yang dipatuhi

- **Envelope & error** — `ApiSuccess`/`ApiFailure`, kode error kontrak, request id.
- **Auth** — bcrypt, access JWT pendek, refresh opaque HttpOnly + rotasi, reuse
  token mencabut seluruh family.
- **Session** — server membuat seed & timestamp, ruleset + config dipin, satu
  sesi aktif per pemain (409), `GET active` untuk pemulihan.
- **Action log** — batch ≤ 50, kontigu dari `acceptedThroughSeq + 1`, dedup
  `(sessionId, seq)`, payload berbeda → 409.
- **Skor** — `achievedAt` dari server, status pending/verified/rejected, hanya
  verified masuk leaderboard, personal best tidak turun.
- **Leaderboard** — best verified per pemain, urut tinggi ↓, `achievedAt` ↑,
  `userId` ↑; window 24 jam rolling dengan fallback; cursor opaque.
- **Snapshot** — hanya active chunk, validasi index/bounds/block/rotasi, revisi
  klien harus naik, revisi server naik per user.
- **Idempotency** — header `Idempotency-Key` per user + route + key; body sama
  me-replay response, body berbeda → 409.
- **Batas payload** — body 1 MiB, 50 action/batch, 200 block/snapshot, page ≤ 50.

## Keputusan & batasan (jujur, sesuai kontrak)

1. **Verifikasi skor masih dasar.** Server menolak tinggi mustahil, seq di depan
   log, dan pertumbuhan tidak wajar; belum ada replay simulasi penuh. Detail:
   `docs/adr/0002-basic-score-verification.md`.
2. **Idempotency in-memory belum atomik lintas request paralel.** Prisma memakai
   unique constraint; memory store cocok untuk demo/tes. Catat ini sebagai
   batasan sebelum produksi.
3. **Redis belum diaktifkan.** `docker-compose.yml` dan config sudah ada, tetapi
   rate limit masih in-memory dan leaderboard dihitung dari database.
4. **`STORE=memory` tidak persisten.** Untuk event nyata, jalankan PostgreSQL.
5. **Satu sesi aktif per pemain** adalah usulan awal kontrak; sesi harus
   di-finish/expire sebelum membuat sesi baru.
6. **Snapshot bukan bukti skor.** Snapshot hanya untuk tampilan active chunk.
7. **D5 sebagian besar selesai**, tetapi: (a) event **gameplay** belum ada karena
   butuh ruleset + leaderboard sendiri (PRD 11.3, menunggu D2 + D4); (b)
   `PowerUpStore`/`RewardStore` masih in-memory, belum ada tabel Prisma; (c)
   tanggal event di katalog masih placeholder; (d) efek `magnet`,
   `special_block`, `precision_drop` belum dipetakan ke gameplay D2. Lihat
   [`docs/HANDOFF-D5.md`](docs/HANDOFF-D5.md).
8. **Tes DB/migrasi belum dijalankan di lingkungan ini** karena tidak ada
   PostgreSQL/Docker; jalankan `npm run test:integration` setelah DB tersedia.
9. **`rulesetId=standard` v1.0.0** adalah satu-satunya ruleset terdaftar. Ruleset
   event terpisah akan ditambahkan lewat PR kontrak bersama D5.

## Untuk D3 dan D5

- Import tipe dan schema dari `@sanmar/shared`; jangan menyalin DTO.
- Gunakan `HttpApiClient` (atau mock dengan interface `ApiClient` yang sama).
- Simpan access token di memori; refresh token sudah HttpOnly, jangan taruh di
  `localStorage`.
- Kirim `Idempotency-Key` acak untuk create session, actions, score, tower,
  finish. Retry memakai key + body yang sama.
- Perlakukan `pending` sebagai belum terverifikasi; hanya `verified` masuk
  leaderboard.
- `currentHeightM` di leaderboard berasal dari snapshot dan boleh berbeda dari
  `scoreHeightM`.

## Client browser (demo D3)

Gunakan Node >= 20 dan jalankan `npm install` dari root. Jalankan client dengan `npm run dev -w @sanmar/client` (alamat ditampilkan oleh Vite), dan server secara terpisah dengan `npm run dev -w @sanmar/server` pada terminal lain. `npm run build` membangun library dan aplikasi browser; `npm run preview -w @sanmar/client` menyajikan build browser. Ekspor library `ApiClient` tetap tersedia. Demo belum terhubung ke server atau skor verified. Lihat [usulan port D3](docs/USULAN-GAMEPLAY-D3.md) untuk batasan dan review yang diperlukan.

### Akun dan data online

Jalankan server (`npm run dev -w @sanmar/server`) dan client (`npm run dev -w @sanmar/client`) di terminal terpisah. Tombol **Akun & leaderboard** memakai proxy Vite untuk `/api`. Lihat [status integrasi D3](docs/STATUS-INTEGRASI-D3.md) untuk cakupan, retry, dan keterbatasan pemulihan sesi. Tes client ke backend memory: `npm run test:online -w @sanmar/client`.

### Contoh kompetitif dan PWA

Menu **Contoh fitur kompetitif** berisi data dummy yang tidak terhubung ke akun atau efek gameplay (jalur nyata lewat `HttpApiClient` dan `SocketClient`). Untuk menguji shell offline, jalankan `npm run build` lalu `npm run preview -w @sanmar/client`; server API tetap dijalankan terpisah jika dibutuhkan. Worker hanya aktif pada build dan tidak menyimpan data API. Strategi sementara, cara uji, dan batasan tercatat di [status P2/PWA](docs/STATUS-P2-PWA-D3.md).
