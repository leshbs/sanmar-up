# Handoff — Developer 5 (Alvin): Competitive Systems & Realtime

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
| `PrismaCompetitiveStore` | **belum** (schema + migration sudah ada) |
| Efek gameplay memakai challenge (D2) | **belum** — menunggu D2 + kalibrasi |

Yang sudah berjalan hari ini: **quiz + challenge end-to-end di backend**,
`STORE=memory`, tanpa WebSocket. Client D3 aman mengandalkan polling inbox.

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
   `consumeChallengeToken` adalah gerbang atomik; request yang gagal validasi
   (self-target, target tidak ada, cooldown) tidak membakar token.
3. **Efek di-roll deterministik dari `challengeId` (sha256)**, sehingga retry
   `POST /api/challenges` tidak bisa menggulir ulang efek yang lebih kuat,
   dan klien bisa memverifikasi payload yang sama.
4. **Efek baru dimulai saat ack `applied`.** `effect.startsAt`/`expiresAt`
   bernilai `null` selama `pending`; itu satu-satunya sumber waktu mulai.
5. **Challenge tidak pernah menyentuh skor.** Tidak ada penulisan ke
   `score_records`, `users.verifiedPersonalBestM`, atau session. Ada tes
   end-to-end yang memastikan personal best tetap sama setelah challenge.
6. **Batasan bersifat 'soft' di `MemoryStore`.** Cek jumlah (30 attempt/jam,
   5 challenge/24 jam, cooldown, antrean 10) adalah cek-then-write; pada
   single-process aman untuk tes/event, tapi adapter Prisma **wajib**
   mengulang cek di dalam transaksi serializable. Sudah ditandai di komentar
   `server/src/store/competitive.ts`.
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
server/src/store/competitive.ts        port CompetitiveStore + tipe record
server/src/store/memory-competitive.ts adapter default
server/src/events/transport.ts         port EventTransport + MemoryEventTransport
server/prisma/schema.prisma            model quiz_questions/quiz_attempts/
                                       challenge_tokens/challenges (aditif)
server/prisma/migrations/20260102000000_competitive/
server/test/quiz.test.ts               10 tes quiz
server/test/challenges.test.ts         12 tes challenge
server/test/competitive-contract.test.ts 2 tes bentuk payload + determinisme
server/test/competitive-helpers.ts     helper mint token/create/ack/inbox
```

## Cara jalan & verifikasi

```bash
npm install
npm run typecheck   # shared + server + client
npm run build
npm test            # 50 tes backend (D4 26 + D5 24), tanpa DB
```

Migrasi baru bersifat aditif dan tidak mengubah tabel D4:

```bash
npm run prisma:generate
npm run prisma:deploy   # menerapkan 20260102000000_competitive
```

## Bukti verifikasi saat serah terima

- `npm run typecheck` — lulus (shared, server, client).
- `npm run build` — lulus.
- `npm test` — **50/50 lulus** (26 tes D4 tetap hijau, 24 tes D5).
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
4. **`PrismaCompetitiveStore`**: implementasi port yang sudah ada; gunakan
   transaksi serializable untuk `consumeChallengeToken`, `resolvePendingChallenge`
   dan semua cek kuota, lalu aktifkan lewat `buildApp({ competitiveStore })`.
5. **Kalibrasi angka** bersama D2/D4 (lihat tabel di atas) dan kebijakan
   tumpukan efek saat refresh/crash.
6. **Seeder bank soal** dari `QUIZ_BANK` ke tabel `quiz_questions` saat
   `STORE=prisma` (sekarang hanya in-memory).

## Catatan untuk developer lain

- **D3**: gunakan tipe dari `@sanmar/shared`, jangan menyalin DTO. Selama
  WebSocket belum ada, poll `GET /api/challenges/inbox`; `correct` sengaja
  `null` sebelum dijawab, jadi jangan mengevaluasi jawaban di klien.
- **D2**: `ChallengeEffectDto` (`kind`, `magnitude`, `durationMs`,
  `startsAt`, `expiresAt`) adalah input resmi untuk efek gameplay. Jangan
  mengarang efek di klien; minta perubahan katalog lewat issue kontrak.
- **D4**: tidak ada perubahan pada modul/port milik D4. Wiring baru hanya
  `buildApp({ competitiveStore, events })` di `server/src/app.ts`.
