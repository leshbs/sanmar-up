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
| WebSocket server + `POST /api/realtime/ticket` | selesai (`ws`, ticket sekali pakai) |
| Power-up (`GET /api/powerups`, inventory, activate) | selesai (katalog di kode) |
| Event + reward (`GET /api/events`, `GET /api/rewards`, claim) | selesai — baru event **cosmetic/competitive** |
| `PrismaCompetitiveStore` (PostgreSQL, transaksi serializable) | selesai (tes integrasi opsional) |
| Efek gameplay memakai challenge (D2) | selesai di klien (`client/src/game/effects.ts` + `D2Adapter`) |
| Klien: `ApiClient` D5 + `SocketClient` | selesai (+ tes online end-to-end) |
| Dokumentasi OpenAPI power-up/event/reward | selesai |

Yang sudah berjalan hari ini: **quiz + challenge end-to-end di backend** pada
kedua backend storage — `STORE=memory` (default) dan `STORE=prisma`
(PostgreSQL) — plus **transport WebSocket**, **power-up**, dan **event + reward**.
Client D3 boleh pindah dari polling ke socket, tapi polling tetap aman sebagai
fallback.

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
| POST | `/api/realtime/ticket` | Tiket socket sekali pakai, TTL 30 detik |
| GET | `/api/powerups` | Katalog power-up, publik |
| GET | `/api/powerups/:id` | Satu power-up, publik |
| GET | `/api/powerups/me/inventory` | Sisa pemakaian, cooldown, power-up aktif |
| POST | `/api/powerups/:id/activate` | Aktifkan; 409 kalau masih ada yang aktif/cooldown, 429 kalau kuota 24 jam habis |
| GET | `/api/events` | Event yang belum berakhir, publik |
| GET | `/api/events/:id` | Detail satu event (`eventId` atau `slug`) |
| GET | `/api/rewards` | Reward milik pemain (`locked` \| `claimable` \| `claimed`) |
| POST | `/api/rewards/:id/claim` | Ambil reward, idempoten |

### Protokol WebSocket

```text
POST /api/realtime/ticket  -> { ticket: 'wst_...', expiresAt }
ws://<host>/api/realtime   -> kirim { "type": "auth", "ticket": "wst_..." } sebagai pesan pertama
                           <- { "type": "ready", userId, apiVersion: 1 }
                           <- { eventId, type, apiVersion: 1, occurredAt, data }  (event per user)
close codes: 4400 pesan bukan auth, 4401 ticket tidak valid/kedaluwarsa/sudah dipakai,
             4408 tidak ada auth dalam 5 detik
```

Spesifikasi HTTP: [`docs/api/openapi.yaml`](api/openapi.yaml), termasuk
power-up, event dan reward. Fixture inventory, detail event dan claim tersedia
di `shared/fixtures/` dan dibandingkan dengan respons backend dalam tes.

### Deployment realtime lebih dari satu proses

Ticket dan daftar socket masih berada di memori proses. Tanpa routing yang
menempelkan mint ticket, upgrade socket, dan penerbit event ke proses yang sama,
autentikasi dapat gagal atau notifikasi hilang. Sticky session saja tidak
menjamin event yang diterbitkan proses lain mencapai socket penerima. Sebelum
deployment multiproses gunakan penyimpanan ticket bersama dengan konsumsi
atomik dan transport pub/sub antarproses; tetap refetch state HTTP saat reconnect
karena notifikasi bersifat at-most-once. Batasi akses pub/sub dan jangan log
ticket. Saat ini implementasi tersebut belum tersedia dan belum diuji.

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
   yang bisa diinspect di tes. `WebSocketEventTransport` mengimplementasikan
   interface yang sama; tidak ada modul bisnis yang perlu diubah.
10. **Token socket tidak pernah ada di URL.** Klien menukar JWT dengan tiket
    sekali pakai 30 detik (`POST /api/realtime/ticket`) lalu mengirim tiket itu
    sebagai pesan pertama. Tiket disimpan di memori (`SocketTicketStore`),
    bukan database: ini detail handshake, bukan data domain, jadi
    `STORE=prisma` tidak butuh tabel baru. Tiket dipakai secara atomik, sehingga
    dua socket tidak mungkin memakai tiket yang sama.
11. **Pengiriman at-most-once.** `publish` hanya mengirim ke socket yang sudah
    terautentikasi dan masih terbuka; tidak ada antrean atau retry. Event adalah
    notifikasi, bukan state: kalau terlewat, klien wajib refetch lewat HTTP
    (`GET /api/challenges/inbox`, leaderboard, dan sejenisnya).
12. **Katalog power-up statis di kode** (`modules/powerups/bank.ts`), bukan
    tabel `powerups`: isinya data desain (nama, deskripsi, durasi, cooldown,
    kuota) yang berubah lewat PR, bukan data pemain. Yang disimpan hanya baris
    aktivasi. Efek gameplay tetap milik D2 — server cuma bilang power-up mana
    yang sedang aktif dan sampai kapan.
13. **Tiga aturan power-up ditegakkan di adapter, bukan hanya di service.**
    Satu power-up aktif per pemain, cooldown per power-up, dan kuota bergulir
    24 jam. Service memberi pesan error yang jelas (409/429 + `retryAfterMs`),
    lalu adapter mengulang cek yang sama secara atomik; kalau kalah balapan,
    hasilnya 409 yang sama, bukan 500.
14. **Event adalah konfigurasi di kode** (`modules/events/catalog.ts`), sesuai
    PRD 11.3. Hanya event **cosmetic** dan **competitive** tanpa modifier yang
    aktif; event gameplay butuh ruleset/leaderboard terpisah yang harus
    disepakati dengan D2 + D4, jadi server tidak mengirim perubahan fisika
    yang belum disetujui siapa pun. Efek visual/theme belum dikerjakan: itu
    wilayah D3.
15. **Status reward dihitung saat dibaca**, bukan disimpan. `locked` berarti
    `now < claimableAt` atau event sudah berakhir; `claimable` berarti jendela
    klaim sedang terbuka; `claimed` berarti ada baris di `RewardStore`.
    Klaim ulang mengembalikan respons yang sama (idempoten), bukan hadiah kedua,
    dan klaim dicek-tulis secara atomik sehingga dua request tidak bisa dapat
    dua hadiah.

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
server/src/store/powerups.ts           port PowerUpStore + tipe katalog/aktivasi
server/src/store/memory-powerups.ts    adapter in-memory (cooldown, kuota, satu aktif)
server/src/store/rewards.ts            port RewardStore (riwayat claim)
server/src/store/memory-rewards.ts     adapter in-memory
server/src/modules/powerups/bank.ts    katalog power-up statis
server/src/modules/powerups/service.ts aturan aktivasi (1 aktif, cooldown, kuota 24 jam)
server/src/modules/powerups/routes.ts  rute GET/POST power-up
server/src/modules/events/definitions.ts tipe event/reward + id publik
server/src/modules/events/catalog.ts   konfigurasi event (kode, bukan DB)
server/src/modules/events/service.ts   status reward dihitung saat dibaca, claim
server/src/modules/events/routes.ts    rute event + reward
server/src/events/tickets.ts           SocketTicketStore + MemorySocketTicketStore
server/src/events/websocket.ts         WebSocketEventTransport (ws, /api/realtime)
server/src/modules/realtime/routes.ts  POST /api/realtime/ticket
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
server/test/realtime.test.ts           6 tes tiket + handshake socket
server/test/powerups.test.ts           5 tes katalog, inventory, cooldown, kuota
server/test/events.test.ts             4 tes event katalog, status reward, claim idempoten
client/src/game/effects.ts             DTO D5 -> AuthorizedEffect D2 (challenge, power-up)
client/src/online/SocketClient.ts      tiket -> socket, reconnect, dedupe eventId
client/test/effects-integration.test.ts 7 tes efek challenge/power-up -> engine D2
client/test/socket-client.test.ts      7 tes handshake, dedupe, reconnect, close code
client/test-online.mjs                 tes end-to-end klien: auth s/d quiz/challenge/
                                       power-up/reward + handshake socket sungguhan
```

## Cara jalan & verifikasi

```bash
npm install
npm run typecheck   # shared + server + client
npm run build
npm test            # 71 tes backend (D4 26 + D5 45), tanpa DB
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
- `npm test` — **71/71 lulus** (26 tes D4 tetap hijau, 45 tes D5).
- Socket diuji lewat handshake sungguhan (`ws` client ke HTTP server asli di port
  acak): tiket sekali pakai, event tidak bocor ke pemain lain, close code
  `4400`/`4401`/`4408`. Sudah di-smoke manual dengan server hasil `buildApp` +
  `app.listen`.
- `npm run test:integration` — *skip* di mesin tanpa PostgreSQL; tes ini butuh
  `DATABASE_URL` dan **belum pernah dijalankan** di mesin pengembangan D5
  (lihat catatan di bawah).
- `prisma validate` + `prisma migrate diff` bersih terhadap schema lama
  (diff hanya berisi tabel/enum/index/FK baru).

## Sisi klien (D5): efek gameplay + realtime

Tiga file baru memindahkan data server ke gameplay tanpa menyalin DTO:

```text
client/src/game/effects.ts        ChallengeEffectDto -> AuthorizedEffect (D2),
                                  PowerUpActivation -> AuthorizedEffect
client/src/game/GameplayPort.ts   + applyEffect(effect) / supportsEffect(kind)
client/src/game/D2Adapter.ts      jembatan ke GameplayEngine.applyAuthorizedEffect
client/src/game/FakeGameplay.ts   efek hanya diterima/ditolak, tanpa fisika
client/src/online/SocketClient.ts tiket -> socket, reconnect, dedupe eventId
client/src/main.ts                applyEffectToGame() untuk game yang sedang jalan
```

- Efek baru berlaku saat `applied`; `challengeEffectInput()` mengembalikan `null`
  selama `pending`/`declined` karena `expiresAt` masih `null`.
- `effectId` yang sama dikembalikan `ALREADY_APPLIED`, jadi ack ganda atau
  refetch tidak menggandakan efek.
- Kind yang belum dipetakan D2 (`magnet`, `special_block`, `precision_drop`)
  menghasilkan `UNSUPPORTED` dari `supportsEffect`, bukan efek karangan.
- `SocketClient` memakai `onReconnect` untuk refetch; event tidak pernah
  dianggap state, jadi frame yang terlewat tidak merusak apa pun.

## Follow-up berikutnya (prioritas)

Pembaruan workspace: `HttpApiClient` sekarang menyediakan method quiz,
challenge, tiket realtime, power-up, event, dan reward. `SocketClient` meminta
tiket baru saat reconnect, membatasi cache deduplikasi, dan memanggil `onReady`
untuk rekonsiliasi HTTP pada setiap koneksi. Pemanggil harus menghentikannya
saat logout/pergantian akun, memuat ulang inbox pada `onReady`, dan memasangnya
di UI; adapter ini belum menerapkan efek gameplay.

Belum ada perubahan pada penyimpanan power-up/reward: klaim power-up masih tidak
menambah inventory dan kedua store tetap memory-only di mode Prisma. Jangan
memakai respons claim sebagai bukti stok bertambah. Tanggal katalog Januari 2026
telah lewat dan harus ditentukan bersama tim sebelum playtest.

1. ~~WebSocket + `POST /api/realtime/ticket`~~ — **selesai**, termasuk klien
   `client/src/online/SocketClient.ts` (tiket baru saat reconnect, dedupe
   `eventId` berbatas, `onReconnect` untuk refetch HTTP). Sisa pekerjaan:
   integrasi `SocketClient.ts` ke UI D3 (termasuk refetch saat reconnect), dan
   adapter WS untuk publikasi leaderboard/tower jika D4 mau memakainya.
2. ~~Power-up~~ — **selesai**. Sisa pekerjaan: efek gameplay-nya (D2) dan
   halaman toko/inventory (D3). Reward bertipe `powerup` sekarang **hanya
   dilaporkan** saat diklaim (`data.powerUp`), belum masuk ke inventory —
   menunggu kesepakatan dengan D2 apakah reward menambah stok permanen atau
   pemakaian sekali. Adapter PostgreSQL untuk `PowerUpStore` juga belum ada
   (default in-memory; tabel `powerups`/`powerup_activations` belum dibuat).
3. ~~Event & reward~~ — **selesai** untuk event cosmetic/competitive. Sisa
   pekerjaan yang butuh persetujuan tim: event **gameplay** (gravitasi,
   distribusi blok) wajib punya ruleset + leaderboard sendiri (PRD 11.3), jadi
   harus disepakati dengan D2 + D4 sebelum ditambahkan ke
   `server/src/modules/events/catalog.ts`. Tanggal event di katalog juga masih
   placeholder dan perlu diganti sebelum playtest. Adapter PostgreSQL untuk
   `RewardStore` belum ada.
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

- **D3**: semua jalur D5 sudah ada di `client/src/services/ApiClient.ts`:
  `startQuizAttempt`, `answerQuizAttempt`, `listChallengeInbox`, `getChallenge`,
  `createChallenge`, `ackChallenge`, `listPowerUps`, `getPowerUp`,
  `getPowerUpInventory`, `activatePowerUp`, `listEvents`, `getEvent`,
  `listRewards`, `claimReward`, `createSocketTicket`. Pakai itu (dan
  `createOnlineOperations` untuk mutation ber-idempotency) — jangan buat jalur
  fetch sendiri, supaya mock dan implementasi nyata tidak berbeda. Mock harus
  mengikuti interface `ApiClient` yang sama.
- **D3**: gunakan tipe dari `@sanmar/shared`, jangan menyalin DTO. Untuk realtime
  pakai `SocketClient` (`client/src/online/SocketClient.ts`):
  `new SocketClient({ url: 'ws://<host>/api/realtime', tickets: api, onEvent })`,
  lalu `connect()`. Reconnect dan dedupe `eventId` sudah diurus; isi
  `onReconnect` dengan refetch HTTP. Polling tetap aman sebagai fallback.
  `correct` sengaja `null` sebelum dijawab, jadi jangan mengevaluasi jawaban di
  klien.
- **D3**: `activatePowerUp` mengembalikan 409 kalau masih ada power-up aktif
  (termasuk yang sama) dan 429 kalau kuota 24 jam habis; ulangi dengan
  `Idempotency-Key` yang sama saat retry, jangan membuat key baru.
- **D2**: `ChallengeEffectDto` (`kind`, `magnitude`, `durationMs`,
  `startsAt`, `expiresAt`) adalah input resmi untuk efek gameplay. Jangan
  mengarang efek di klien; minta perubahan katalog lewat issue kontrak. Jembatan
  sudah ada di `client/src/game/effects.ts` + `D2Adapter.applyEffect()`, jadi
  cukup mengubah `GameplayEngine` kalau mapping berubah. Kind yang belum
  dipetakan (`magnet`, `special_block`, `precision_drop`) dilaporkan
  `UNSUPPORTED` lewat `supportsEffect()` — beri tahu D5 kalau sudah didukung
  supaya mapping klien ikut diubah.
- **D4**: tidak ada perubahan pada modul/port milik D4. Wiring baru hanya
  `buildApp({ competitiveStore, events })` di `server/src/app.ts`;
  `buildApp` sekarang memakai `createCompetitiveStore(config)`, jadi mode
  `STORE=prisma` memakai PostgreSQL untuk quiz/challenge tanpa konfigurasi
  tambahan.
- **Semua**: adapter PostgreSQL **belum diverifikasi terhadap database nyata**
  di mesin pengembangan D5 (tidak ada PostgreSQL/Docker). Yang terverifikasi:
  typecheck, build, 71 tes backend in-memory, 78 tes klien (+ tes online
  end-to-end lewat `app.inject` dan socket sungguhan), `prisma validate`.
  Jalankan `DATABASE_URL=... npm run test:integration` sebelum deploy.
