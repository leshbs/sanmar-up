# AGENTS.md — read me first

Repo ini adalah monorepo **SANMAR UP! / TOWER UP!** (game stacking fisika).
Kontrak kerja tim ada di [`KONTRAK-KERJA-DAN-INTEGRASI.md`](KONTRAK-KERJA-DAN-INTEGRASI.md),
pembagian tugas di [`JOBDESK-DAN-TODO.md`](JOBDESK-DAN-TODO.md), dan requirement di
[`SANMAR UP PRD.md`](SANMAR UP PRD.md).

## Status per developer

| Dev | Area | Status |
| --- | --- | --- |
| D1 Adriel | Core physics / determinism | lihat branch/PR masing-masing |
| D2 Mikael | Gameplay rules | lihat branch/PR masing-masing |
| D3 Lesharo | UI | lihat branch/PR masing-masing |
| **D4 Matthew** | **Backend core, auth, session, score, leaderboard, tower snapshot** | **selesai — lihat [`docs/HANDOFF-D4.md`](docs/HANDOFF-D4.md)** |
| D5 | Competitive systems (quiz, challenge, power-up, event, reward, realtime) | **sebagian — quiz, challenge, realtime, power-up, dan event/reward (cosmetic/competitive) selesai, lihat [`docs/HANDOFF-D5.md`](docs/HANDOFF-D5.md)**; event gameplay menunggu D2 + D4 |

Jangan mengklaim pekerjaan developer lain sudah selesai hanya dari dokumen ini.
Selalu cek kode dan `git log`.

## Perintah wajib sebelum menyatakan selesai

```bash
npm install
npm run typecheck     # shared + server + client
npm run build
npm test              # 71 tes backend (D4 + D5), in-memory, tanpa DB
npm test -w @sanmar/client  # 78 tes klien (engine D2, efek D5, socket)
npm run test:online -w @sanmar/client  # end-to-end klien -> server buildApp
```

Smoke test end-to-end (butuh server jalan di terminal lain):

```bash
npm run dev
npm run smoke
```

## Aturan integrasi

- Tipe dan Zod schema bersama ada di `@sanmar/shared` (`shared/src/`). **Jangan
  menyalin DTO**; import dari package.
- Client memakai kontrak `ApiClient` di `client/src/services/ApiClient.ts`.
  Mock untuk D3/D5 harus mengimplementasikan interface yang sama.
- API memakai prefix `/api`, envelope `{ data, meta }` / `{ error, meta }`,
  `meta.apiVersion = 1`, header `x-request-id`.
- Kirim `Idempotency-Key` untuk create session, actions, score, tower, finish.
- Hanya skor `verified` yang masuk leaderboard; `pending` berarti belum terverifikasi.
- Endpoint D5 yang **sudah** ada: quiz (`/api/quiz/attempts*`), challenge
  (`/api/challenges*`), realtime (`POST /api/realtime/ticket` +
  `ws://<host>/api/realtime`), power-up (`/api/powerups*`), dan event/reward
  (`/api/events*`, `/api/rewards*`), lihat
  [`docs/HANDOFF-D5.md`](docs/HANDOFF-D5.md). Event **gameplay** belum ada karena
  butuh ruleset/leaderboard terpisah — jangan menganggapnya berjalan.
- Database: default `STORE=memory` (tanpa setup). Produksi `STORE=prisma` +
  PostgreSQL; schema, migration, dan seed ada di `server/prisma/`. Quiz/challenge
  ikut pindah ke PostgreSQL lewat `createCompetitiveStore`
  (`server/src/store/prisma-competitive.ts`) dan bank soal disemai otomatis saat
  boot.
- Jangan commit `node_modules/`, `dist/`, `.env`, atau file build lain; sudah
  di-ignore oleh `.gitignore`.

## Dokumen penting

- `docs/HANDOFF-D4.md` — apa yang D4 kerjakan, keputusan, batasan, file map.
- `docs/HANDOFF-D5.md` — quiz + challenge, batasan, angka yang perlu dikalibrasi,
  dan follow-up realtime/power-up/event/reward.
- `docs/api/openapi.yaml` — spesifikasi endpoint backend.
- `docs/adr/` — keputusan arsitektur (storage, verifikasi skor, leaderboard).
- `README.md` — cara jalan, tes, mode PostgreSQL.
