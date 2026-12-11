# Handoff — Developer 5: Competitive Systems & Realtime

Dokumen ini merangkum status pekerjaan D5 supaya developer berikutnya tidak
menebak-nebak. Sumber kebenaran tetap
[`KONTRAK-KERJA-DAN-INTEGRASI.md`](../KONTRAK-KERJA-DAN-INTEGRASI.md) dan
[`SANMAR UP PRD.md`](../SANMAR UP PRD.md); kalau dokumen ini berbeda dengan
kontrak, kontrak menang.

## Status ringkas

| Area | Status |
| --- | --- |
| Tipe + Zod bersama (`shared/src/competitive*.ts`) | selesai |
| Quiz (attempt bertenaga server, token challenge) | selesai |
| Challenge (create, inbox, detail, ack) | selesai |
| Transport event (publish/observe) | selesai, in-memory |
| WebSocket server + ticket endpoint | **belum** |
| Power-up, event, reward (`GET /api/powerups`, inventory, event, reward) | **belum** |
| `PrismaCompetitiveStore` (PostgreSQL, transaksi serializable) | selesai (tes integrasi opsional) |
| Efek gameplay memakai challenge (D2) | **belum** — menunggu D2 + kalibrasi |

Yang sudah berjalan hari ini: **quiz + challenge end-to-end di backend** pada
kedua backend storage — `STORE=memory` (default) dan `STORE=prisma`
(PostgreSQL) — tanpa WebSocket. Client D3 aman mengandalkan polling inbox.

## Endpoint baru

| Method | Path | Keterangan |
| --- | --- | --- |
| POST | `/api/quiz/attempts` | Mulai attempt, body opsional `{ category }` |
| GET | `/api/quiz/attempts/:id` | Baca attempt sendiri (`open` \| `answered` \| `expired`) |
| POST | `/api/quiz/attempts/:id/answer` | `{ optionIndex: 0..3 }` |
| POST | `/api/challenges` | `{ token, targetUserId }`, idempoten |
| GET | `/api/challenges/inbox` | `?status=&cursor=&limit=` |
| GET | `/api/challenges/:id` | Pengirim atau target saja |
| POST | `/api/challenges/:id/ack` | `{ outcome: 'applied' \| 'declined' }`, idempoten |

Spesifikasi lengkap: [`docs/api/openapi.yaml`](api/openapi.yaml) (tag `quiz` dan
`challenges`).

## Alur kompetitif

```text
POST /api/quiz/attempts            -> attempt open (TTL 15s, 1 attempt terbuka/pemain)
POST /api/quiz/attempts/:id/answer -> benar? token `ctk_...` sekali pakai (TTL 10 menit)
POST /api/challenges {token,target}-> challenge `pending`, event `challenge:received` ke target
POST /api/challenges/:id/ack       -> `applied` (efek mulai) / `declined`
                                      event `challenge:resolved` ke pengirim
```

## Keputusan penting (dan alasannya)

1. **Jawaban benar tidak pernah ikut di payload soal.** `QuizQuestionDto` hanya
   berisi `questionId/category/difficulty/prompt/options`; `correct` baru muncul
   setelah attempt dijawab. Ada tes yang menjaga daftar key ini.
2. **Token challenge hanya dari jawaban benar dan hanya sekali pakai.**
   Token dibakar di dalam `createChallenge` (bukan lewat panggilan terpisah),
   jadi request yang gagal validasi (self-target, target tidak ada, cooldown,
   kuota) tidak membakar token, dan dua request bersamaan tidak mungkin memakai
   token yang sama. Jawaban quiz juga atomik: `confirmQuizAttempt` hanya
   mengubah attempt yang masih `open`.
3. **Efek di-roll deterministik dari `challengeId` (sha256)**, sehingga retry
   `POST /api/challenges` tidak bisa menggulir ulang efek yang lebih kuat,
   dan klien bisa memverifikasi payload yang sama.
4. **Efek baru dimulai saat ack `applied`.** `effect.startsAt`/`expiresAt`
   bernilai `null` selama `pending`; itu satu-satunya sumber waktu mulai.
5. **Challenge tidak pernah menyentuh skor.** Tidak ada penulisan ke
   `score_records`, `users.verifiedPersonalBestM`, atau session. Ada tes
   end-to-end yang memastikan personal best tetap sama setelah challenge.
6. **Batasan (30 attempt/jam, 5 challenge/24 jam, cooldown, antrean 10)
   dicek dua kali.** `QuizService`/`ChallengeService` tetap punya pre-check
   supaya pesan error ramah, lalu adapter **mengulang cek yang sama** dengan
   angka dari `COMPETITIVE_LIMITS`. Di `MemoryCompetitiveStore` cek dan tulis
   tidak dipisah `await`, jadi aman di satu proses. Di
   `PrismaCompetitiveStore` semuanya berjalan di satu transaksi
   `Serializable`; kalau PostgreSQL membatalkan transaksi (`40001`/`40P01` → Prisma
   `P2034`), adapter mengembalikan error HTTP yang sama (`409`/`429`), bukan 500.
7. **Ownership tetap di D4.** Challenge membaca user lewat `Store` milik D4
   (`findUserById`), bukan query tabel `users` langsung, sesuai kontrak §2.
8. **Idempotency `ack` di-scope per `challengeId`**, mengikuti aturan D4 (URL
   konkret), supaya satu key tidak me-replay response challenge lain. `create`
   sudah unik per token sehingga scope URL sudah cukup.
9. **Event ditulis lewat port `EventTransport`**, default `MemoryEventTransport`
   yang bisa diinspect di tes. Adapter WebSocket tinggal mengimplementasikan
   interface yang sama; tidak ada modul bisnis yang perlu diubah.

## Batasan & angka yang masih perlu dikalibrasi

Semua angka ada di `COMPETITIVE_LIMITS` (`shared/src/competitive.ts`) dan
masih **usulan** — PRD §9.5 dan kontrak §15 meminta kalibrasi lewat playtest
bersama D2/D4:

| Konstanta | Nilai sekarang | Pemilik keputusan |
| --- | --- | --- |
| `quiz.attemptTtlMs` | 15.000 ms | D5 + playtest |
| `quiz.maxAttemptsPerHour` | 30 | D5 |
| `quiz.recentQuestionWindow` | 10 soal | D5 |
| `challenge.tokenTtlMs` | 10 menit | D5 |
| `challenge.inboxTtlMs` | 24 jam | D5 |
| `challenge.senderLimitPer24h` | 5 | D5 + D4 |
| `challenge.targetCooldownMs` | 10 menit | PRD §9.5 |
| `challenge.maxPendingPerTarget` | 10 | D5 |
| `effect.minMagnitude` / `maxMagnitude` | 0,25 / 1,0 | D2 |
| `effect.minDurationMs` / `maxDurationMs` | 3.000 / 8.000 ms | D2 |

Pertanyaan terbuka untuk D2 + D4 (kontrak §15): apakah dua efek dari penyihir
berbeda bisa menumpuk atau yang terakhir menang, dan bagaimana efek dipulihkan
saat refresh/crash. Implementasi sekarang: efek **tidak menumpuk di server** —
server hanya menyimpan satu record efek per challenge dengan
`startsAt`/`expiresAt`; kebijakan tumpukan ada di klien/D2.

## File map D5

```text
shared/src/competitive.ts              DTO + katalog efek/power-up + COMPETITIVE_LIMITS
shared/src/competitive-schemas.ts      Zod request (strict, tanpa field tak dikenal)
shared/fixtures/quiz-*.json            contoh response quiz
shared/fixtures/challenge-inbox*.json  contoh response inbox
shared/fixtures/error-410-expired.example.json
server/src/modules/quiz/bank.ts        32 soal (4 kategori x 8), jawaban diverifikasi
server/src/modules/quiz/service.ts     attempt lifecycle, token, anti-kecurangan
server/src/modules/quiz/routes.ts      tiga route quiz
server/src/modules/challenges/service.ts aturan create/ack, roll efek, event
server/src/modules/challenges/routes.ts  empat route challenge
server/src/store/competitive.ts        port CompetitiveStore + tipe record + limits
server/src/store/memory-competitive.ts adapter default
server/src/store/prisma-competitive.ts adapter PostgreSQL (transaksi serializable)
server/src/store/index.ts              createStore + createCompetitiveStore
server/src/events/transport.ts         port EventTransport + MemoryEventTransport
server/prisma/schema.prisma            model quiz_questions/quiz_attempts/
                                       challenge_tokens/challenges (aditif)
server/prisma/migrations/20260102000000_competitive/
server/prisma/seed.ts                  demo user + seeder bank soal (idempoten)
server/test/quiz.test.ts               10 tes quiz
server/test/challenges.test.ts         12 tes challenge
server/test/competitive-contract.test.ts 2 tes bentuk payload + determinisme
server/test/competitive-store.test.ts  6 tes kontrak store (token sekali pakai,
                                       kuota, answer ganda, status code)
server/test/integration/competitive.test.ts
                                       tes PostgreSQL opsional (skip tanpa
                                       DATABASE_URL)
server/test/competitive-helpers.ts     helper mint token/create/ack/inbox
```

## Cara jalan & verifikasi

```bash
npm install
npm run typecheck   # shared + server + client
npm run build
npm test            # 56 tes backend (D4 26 + D5 30), tanpa DB
```

Migrasi baru bersifat aditif dan tidak mengubah tabel D4. Mode PostgreSQL:

```bash
npm run prisma:generate
npm run prisma:deploy                       # menerapkan 20260102000000_competitive
STORE=prisma npm run prisma:seed            # demo user + 32 soal (idempoten)
DATABASE_URL=... npm run test:integration   # tes adapter PostgreSQL
```

`npm run dev` dengan `STORE=prisma` juga menyemai bank soal saat boot
(`createCompetitiveStore` → `seedQuizQuestions(QUIZ_BANK)`, `createMany` +
`skipDuplicates`), jadi `prisma:seed` hanya perlu untuk database yang disiapkan
lebih dulu. Tes integrasi otomatis *skip* kalau `DATABASE_URL` tidak di-set.

## Bukti verifikasi saat serah terima

- `npm run typecheck` — lulus (shared, server, client).
- `npm run build` — lulus.
- `npm test` — **56/56 lulus** (26 tes D4 tetap hijau, 30 tes D5).
- `npm run test:integration` — *skip* di mesin tanpa PostgreSQL; tes ini butuh
  `DATABASE_URL` dan **belum pernah dijalankan** di mesin pengembangan D5
  (lihat catatan di bawah).
- `prisma validate` + `prisma migrate diff` bersih terhadap schema lama
  (diff hanya berisi tabel/enum/index/FK baru).

## Follow-up berikutnya (prioritas)

1. **WebSocket + `POST /api/realtime/ticket`**: ticket sekali pakai TTL 30 detik
   (`COMPETITIVE_LIMITS.socketTicketTtlMs`), autentikasi sebagai pesan pertama
   `{ type: 'auth', ticket }`, bukan di URL. `SocketEvent`/`SocketAuthMessage`
   sudah ada di `shared/src/types.ts`; `EventTransport` tinggal diimplementasikan
   dengan adapter WS.
2. **Power-up**: `GET /api/powerups`, `GET /api/powerups/me/inventory`,
   `POST /api/powerups/:id/activate` — katalog `POWER_UP_KINDS` (9 jenis) sudah
   ada; butuh tabel inventory + cooldown & limit per pemain.
3. **Event & reward**: `GET /api/events`, `GET /api/events/:id`,
   `GET /api/rewards`, `POST /api/rewards/:id/claim`. Event gameplay wajib
   ruleset sendiri supaya skor tetap sebanding.
4. ~~`PrismaCompetitiveStore`~~ — **selesai**, termasuk wiring
   `createCompetitiveStore` di `server/src/store/index.ts`. Sisa pekerjaan:
   jalankan `npm run test:integration` terhadap PostgreSQL sungguhan, lalu cek
   apakah retry `P2034` (atau `$transaction(..., { maxWait, timeout })`) perlu
   ditambah kalau beban bersamaan tinggi.
5. **Kalibrasi angka** bersama D2/D4 (lihat tabel di atas) dan kebijakan
   tumpukan efek saat refresh/crash.
6. ~~Seeder bank soal~~ — **selesai**: `seedQuizQuestions` dipanggil saat
   `STORE=prisma` dan di `server/prisma/seed.ts`; keduanya idempoten.

## Catatan untuk developer lain

- **D3**: gunakan tipe dari `@sanmar/shared`, jangan menyalin DTO. Selama
  WebSocket belum ada, poll `GET /api/challenges/inbox`; `correct` sengaja
  `null` sebelum dijawab, jadi jangan mengevaluasi jawaban di klien.
- **D2**: `ChallengeEffectDto` (`kind`, `magnitude`, `durationMs`,
  `startsAt`, `expiresAt`) adalah input resmi untuk efek gameplay. Jangan
  mengarang efek di klien; minta perubahan katalog lewat issue kontrak.
- **D4**: tidak ada perubahan pada modul/port milik D4. Wiring baru hanya
  `buildApp({ competitiveStore, events })` di `server/src/app.ts`;
  `buildApp` sekarang memakai `createCompetitiveStore(config)`, jadi mode
  `STORE=prisma` memakai PostgreSQL untuk quiz/challenge tanpa konfigurasi
  tambahan.
- **Semua**: adapter PostgreSQL **belum diverifikasi terhadap database nyata**
  di mesin pengembangan D5 (tidak ada PostgreSQL/Docker). Yang terverifikasi:
  typecheck, build, 56 tes in-memory, `prisma validate`. Jalankan
  `DATABASE_URL=... npm run test:integration` sebelum deploy.
