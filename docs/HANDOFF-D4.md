# Handoff — Developer 4 (Matthew): Backend Core & Leaderboard

Dokumen ini merangkum pekerjaan D4 supaya agent/developer berikutnya tidak
menebak-nebak. Sumber kebenaran tetap
[`KONTRAK-KERJA-DAN-INTEGRASI.md`](../KONTRAK-KERJA-DAN-INTEGRASI.md) dan
[`JOBDESK-DAN-TODO.md`](../JOBDESK-DAN-TODO.md); kalau dokumen ini berbeda dengan
kontrak, kontrak menang.

## Ringkasan

Backend Fastify + TypeScript strict untuk akun, session online, action log,
skor, leaderboard, dan snapshot tower. Satu port `Store` dengan dua adapter:
`MemoryStore` (default, tanpa setup) dan `PrismaStore` (PostgreSQL, jalur
produksi). Kontrak client ada di `client/src/services/ApiClient.ts`; tipe dan
schema bersama di `@sanmar/shared`.

Status: **selesai untuk scope D4**, dengan batasan yang didokumentasikan di
bagian akhir. Endpoint kompetitif D5 belum ada di sini.

## Yang diimplementasikan

| Area | Detail |
| --- | --- |
| Auth | Register/login/logout, bcrypt, access JWT 15 menit, refresh opaque HttpOnly `sanmar_rt` dengan rotasi + reuse detection (cabut family) |
| Players | `GET /api/player/profile` (verified personal best), `GET /api/player/:id/tower` |
| Sessions | Seed + ruleset dipin server, satu sesi aktif online per pemain (409), `GET active`, finish idempoten |
| Actions | Batch ≤ 50, kontigu dari `acceptedThroughSeq + 1`, dedup `(sessionId, seq)`, payload beda → 409 |
| Scores | `pending` → `verified` / `rejected`, `achievedAt` dari server, personal best tidak turun |
| Leaderboard | Global + rolling 24 jam, best verified per pemain, tie-break tinggi ↓ → `achievedAt` ↑ → `userId` ↑, fallback otomatis, cursor pagination, rank sendiri |
| Tower snapshot | Hanya active chunk, validasi index/bounds/block/rotasi, `clientRevision` harus naik, `revision` server naik per user |
| Idempotency | Header `Idempotency-Key`, scope `userId + method + URL konkret + key`, body sama → replay, body beda → 409 |
| Kontrak HTTP | Envelope `{data, meta}` / `{error, meta}`, `apiVersion: 1`, `x-request-id`, kode error kontrak |
| Database | Prisma schema + migration SQL + seed; `PrismaStore` memakai transaksi serializable untuk invariant session/snapshot |

### Endpoint

| Method | Path |
| --- | --- |
| GET | `/api/health` |
| POST | `/api/auth/register` |
| POST | `/api/auth/login` |
| POST | `/api/auth/refresh` |
| POST | `/api/auth/logout` |
| GET | `/api/player/profile` |
| GET | `/api/player/:id/tower` |
| POST | `/api/game/sessions` |
| GET | `/api/game/sessions/active` |
| POST | `/api/game/sessions/:id/finish` |
| POST | `/api/game/sessions/:id/actions` |
| PUT | `/api/game/sessions/:id/tower` |
| POST | `/api/scores` |
| GET | `/api/scores` |
| GET | `/api/scores/:id` |
| GET | `/api/leaderboard/global` |
| GET | `/api/leaderboard/me` |

Spesifikasi lengkap: [`docs/api/openapi.yaml`](api/openapi.yaml).

## Keputusan penting (dan alasannya)

1. **`STORE=memory` default.** Mesin build tidak punya Docker/PostgreSQL/Redis,
   jadi backend harus bisa langsung jalan. PostgreSQL tetap jalur produksi lewat
   `STORE=prisma`. Lihat [`ADR 0001`](adr/0001-storage-memory-default-prisma-production.md).
2. **Verifikasi skor masih dasar.** Server menolak tinggi mustahil, `lastActionSeq`
   di depan log, dan pertumbuhan tidak wajar; belum ada replay simulasi penuh.
   Lihat [`ADR 0002`](adr/0002-basic-score-verification.md).
3. **Leaderboard dihitung di memori** dari skor verified (cukup untuk skala event).
   Lihat [`ADR 0003`](adr/0003-leaderboard-ranking-and-window.md).
4. **Redis belum dipakai runtime.** `docker-compose.yml` sudah menyiapkan Redis,
   tetapi rate limit masih in-memory dan leaderboard belum di-cache.
5. **Idempotency key di-scope ke URL konkret**, bukan route template. Tanpa ini,
   key yang sama untuk dua session berbeda akan salah replay.
6. **`rulesetId=standard` v1.0.0** adalah satu-satunya ruleset terdaftar. Ruleset
   event baru harus lewat perubahan kontrak bersama D5.

## Data model

Lihat `server/prisma/schema.prisma`. Tabel: `users`, `refresh_tokens`,
`game_sessions`, `session_actions`, `score_records`, `tower_snapshots`,
`idempotency_keys`. Migration awal ada di
`server/prisma/migrations/20260101000000_init/migration.sql`.

Invariant yang dijaga:

- `users.username` dan `users.email` unik.
- `session_actions (sessionId, seq)` unik.
- Satu sesi `active` per user (dicek di transaksi + jalur Prisma).
- `tower_snapshots` primary key `userId`; `clientRevision` monoton naik.
- `idempotency_keys` primary key `scopeKey`; TTL dari `IDEMPOTENCY_TTL_SEC`.

## Environment

| Variable | Default | Keterangan |
| --- | --- | --- |
| `STORE` | `memory` | `memory` atau `prisma` |
| `DATABASE_URL` | — | Wajib saat `STORE=prisma` |
| `REDIS_URL` | — | Disiapkan, belum dipakai runtime |
| `JWT_SECRET` | dev-only secret | Wajib diganti di produksi |
| `PORT` / `HOST` | `3000` / `0.0.0.0` | |
| `CORS_ORIGIN` | `http://localhost:5173` | Pisahkan dengan koma |
| `ACCESS_TOKEN_TTL_SEC` | `900` | |
| `REFRESH_TOKEN_TTL_SEC` | `2592000` | 30 hari |
| `RATE_LIMIT_MAX` / `RATE_LIMIT_WINDOW` | `120` / `1 minute` | In-memory |
| `IDEMPOTENCY_TTL_SEC` | `86400` | |

Contoh ada di `.env.example` dan `server/.env.example` (khusus Prisma CLI).

## Cara jalan & verifikasi

```bash
npm install
npm run dev        # http://localhost:3000, STORE=memory
npm test           # 26 tes, tanpa DB
npm run typecheck  # shared + server + client
npm run build
npm run smoke      # butuh server jalan
```

Mode PostgreSQL:

```bash
docker compose up -d postgres redis
cp .env.example .env
cp server/.env.example server/.env
npm run prisma:generate
npm run prisma:deploy
npm run prisma:seed
# set STORE=prisma di .env, lalu npm run dev
```

Tes integrasi DB (opsional):

```bash
# PowerShell
$env:DATABASE_URL="postgresql://sanmar:sanmar@localhost:5432/sanmar?schema=public"
npm run test:integration
```

## Bukti verifikasi saat handoff

- `npm run typecheck` — lulus (shared, server, client).
- `npm run build` — lulus.
- `npm test` — **26/26 lulus** (Fastify `inject`, `MemoryStore`, `FakeClock`).
- Smoke test live — health → register → login → session → 5 action → skor
  `verified` 120m → leaderboard rank 1 → profil best 120m.

## Batasan / follow-up (jangan dianggap selesai)

1. **Tes PostgreSQL/migrasi belum dijalankan** di mesin handoff (tidak ada
   Docker/`psql`). Tes integrasi sudah disiapkan; jalankan setelah DB tersedia.
2. **Belum anti-cheat penuh.** Perlu replay deterministik bersama D1/D2.
3. **Redis belum aktif** untuk rate limit/cache.
4. **`STORE=memory` tidak persisten**; data hilang saat restart.
5. **Satu sesi aktif per pemain** — sesi harus finish/expire sebelum sesi baru.
6. **Snapshot bukan bukti skor**, hanya untuk tampilan active chunk.
7. **Endpoint D5 belum ada**: quiz, challenge, power-up, event, reward, realtime
   ticket, WebSocket.

## Untuk developer berikutnya

- **D1/D2**: aturan fisika/skor harus masuk ke ruleset di `shared/src/` dan
  dipakai server; jangan hardcode di route. Replay verification adalah follow-up
  bersama.
- **D3**: pakai `ApiClient` dan tipe dari `@sanmar/shared`. Simpan access token di
  memori; refresh token sudah HttpOnly. Kirim `Idempotency-Key` untuk mutasi.
- **D5**: tambahkan modul baru di `server/src/modules/`, daftarkan di
  `server/src/app.ts`, perluas Prisma schema lewat migration baru, dan update
  OpenAPI + kontrak. Jangan mengubah bentuk envelope/error yang sudah ada.
- Semua perubahan skema/endpoint harus lewat issue
  `.github/ISSUE_TEMPLATE/contract-change.md`.

## Peta file

```text
AGENTS.md                         panduan singkat untuk agent
README.md                         cara jalan, tes, mode PostgreSQL
shared/src/types.ts               DTO lintas network
shared/src/schemas.ts             Zod request/response
shared/src/ruleset.ts             ruleset standard v1 + helper chunk
shared/fixtures/                  contoh response untuk D3/D5
server/src/app.ts                 factory Fastify, plugin, error handler
server/src/main.ts                entrypoint + load .env
server/src/config.ts              env -> AppConfig
server/src/errors.ts              ApiError + kode kontrak
server/src/http.ts                envelope, parse, idempotency, cursor
server/src/auth/                  password, JWT, refresh rotation, cookie
server/src/modules/auth/          register/login/refresh/logout
server/src/modules/players/       profil + tower pemain lain
server/src/modules/sessions/      session, actions, tower snapshot
server/src/modules/scores/        submit, verifikasi dasar, riwayat
server/src/modules/leaderboard/   ranking, window, pagination
server/src/store/types.ts         port Store
server/src/store/memory.ts        adapter default
server/src/store/prisma.ts        adapter PostgreSQL
server/prisma/                    schema, migrations, seed
server/test/                      26 tes + integration/postgres.test.ts
client/src/services/ApiClient.ts  kontrak client untuk D3/D5
docs/api/openapi.yaml             spesifikasi API
docs/adr/                         keputusan arsitektur
scripts/smoke.ps1                 smoke test end-to-end
```
