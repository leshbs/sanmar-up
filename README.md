# SANMAR UP! / TOWER UP!

Game stacking puzzle berbasis fisika untuk mobile web: pemain mengatur dan menjatuhkan tetromino untuk membangun menara, menjaga keseimbangannya, dan mengejar rekor tinggi. Proyek ini juga menyiapkan akun, leaderboard, dan fitur kompetitif asynchronous.

Repositori ini adalah monorepo TypeScript dengan Phaser 3, Matter.js, Vite, Fastify, Zod, PostgreSQL, dan Prisma. Kondisi di bawah merangkum kode pada checkout saat ini; proyek masih berupa **prototype**, belum dinyatakan siap rilis.

## Progres aplikasi

| Area | Kondisi saat ini |
| --- | --- |
| Permainan lokal | Scene Phaser memakai gameplay engine dan adapter Matter.js. Ada tujuh bentuk, gerak horizontal, rotasi 90°, drop, stabilisasi, kamera, collapse/rebuild, dan preview balok berikutnya. Parameter fisika serta pengalaman bermain masih perlu kalibrasi dan playtest. |
| Tinggi dan tower | Current height, best lokal, best terverifikasi, struktur terhubung ke foundation, dan pembuatan active chunk tersedia di gameplay. Best lokal disimpan di browser; bisa hilang jika penyimpanan dibersihkan. |
| Antarmuka | Menu, kontrol tombol sentuh dan keyboard, pause, rebuild, HUD dan feedback audio tersedia. Pengujian pada berbagai browser dan perangkat fisik masih diperlukan. |
| Akun dan leaderboard | API dan dashboard menyediakan registrasi/login, profil, metadata sesi, riwayat skor, leaderboard, dan preview active chunk pemain lain. API menyediakan leaderboard all-time dan rolling 24 jam. |
| Gameplay online | **Belum terhubung end-to-end.** Permainan memakai seed lokal dan belum mengirim action, skor, atau snapshot ke sesi online. Dashboard dapat membuat/menutup sesi, tetapi tidak memulihkan state permainan setelah reload. |
| Quiz untuk lanjut | Alur latihan tersedia dari layar nyawa habis: perlu login dan sesi server aktif; quiz berisi tiga jawaban benar yang dibutuhkan dengan batas 15 detik per soal dan paling banyak satu mulai per jam. Hasil lulus diklaim sekali, lalu gameplay lokal melanjutkan state yang tertahan dengan satu nyawa. Aturan ini masih baseline playtest. |
| Quiz, challenge, power-up, event, reward | Endpoint backend tersedia untuk quiz dan challenge, inventory/power-up, event kosmetik/kompetitif, dan reward. Dashboard membaca inventori, event, dan reward, tetapi belum menyediakan aktivasi atau klaim. Menu **Contoh fitur kompetitif** memakai data mock, bukan alur kompetitif nyata. |
| Realtime | Server WebSocket dan client tersedia dengan tiket serta reconnect/refetch. Belum seluruh jenis notifikasi dan alur efek diintegrasikan ke gameplay. |
| PWA | Manifest, ikon, dan service worker untuk shell offline tersedia pada build produksi. Offline memerlukan shell yang sebelumnya berhasil di-cache; tidak ada sinkronisasi skor offline. Pengujian instalasi dan lifecycle pada perangkat nyata masih diperlukan. |

### Batasan penting

- Skor baru tetap `pending` setelah pemeriksaan dasar; replay belum tersedia. Leaderboard masih dapat menampilkan skor lama `verified` yang hanya lolos pemeriksaan dasar, sehingga belum layak untuk kompetisi berhadiah.
- Quiz untuk lanjut hanya mencatat dan memvalidasi hasil quiz di server. Server belum menguasai jumlah nyawa atau state fisika; kelanjutan masih terjadi pada engine lokal dan bukan bukti skor atau sesi kompetitif yang tervalidasi. Pengelompokan beberapa balok yang jatuh dan perlakuan collapse total juga masih perlu disepakati serta diuji.
- Snapshot hanya merepresentasikan highest active chunk untuk tampilan, bukan bukti skor atau state lengkap untuk memulihkan permainan.
- Event yang mengubah gameplay belum tersedia; perlu ruleset dan leaderboard terpisah. Sebagian efek gameplay belum didukung atau masih perlu kalibrasi, termasuk pemulihan saat client crash.
- Mode `STORE=memory` kehilangan data saat server restart. Dengan `STORE=prisma`, data inti serta quiz/challenge menggunakan PostgreSQL, tetapi power-up, reward, tiket socket, dan transport realtime masih di memori proses. Redis belum digunakan oleh runtime.
- Mekanisme idempotensi dan rate limit belum menjamin koordinasi lintas proses; deployment multi-instance, keamanan produksi, performa, dan pemulihan data masih memerlukan pengujian.

Rencana perubahan kontrak, review lintas pemilik, dan pengukuran perangkat serta jaringan ada di [rencana integrasi dan pengukuran](docs/RENCANA-INTEGRASI-DAN-PENGUKURAN.md). Target rilis dan persetujuan review belum diklaim tercapai.

## Menjalankan proyek

Persyaratan: Node.js **20 atau lebih baru** dan npm. Docker diperlukan hanya jika ingin menjalankan PostgreSQL melalui Compose. Jalankan dari root repo:

```bash
npm install
```

Jalankan server dan client pada **dua terminal**:

```bash
# Terminal 1 — backend, default STORE=memory
npm run dev
```

```bash
# Terminal 2 — client Vite
npm run dev -w @sanmar/client
```

Buka alamat yang ditampilkan Vite, biasanya `http://localhost:5173`. Server default ada di `http://localhost:3000`; health check tersedia di `http://localhost:3000/api/health`. Perintah `npm run dev` di root hanya menjalankan **server**. Vite mem-proxy HTTP dan WebSocket `/api` ke server lokal; deployment perlu mengatur routing tersebut sendiri.

Di menu, **Mulai bermain** membuka permainan lokal. **Akun & leaderboard** menggunakan server, sedangkan **Contoh fitur kompetitif** menampilkan mock. Data demo lokal tidak dikirim sebagai skor online.

Untuk mencoba quiz-lanjut, jalankan server dan client lalu mulai permainan lokal. Saat nyawa habis, pilih **Jawab quiz** dan masuk dengan akun. Client akan mengambil sesi server aktif atau membuat sesi standar jika belum ada. Jawaban lulus memungkinkan latihan lokal berlanjut dari state yang tertahan dengan satu nyawa; mulai ulang tetap tersedia. Quiz memerlukan koneksi ke server. Alur ini belum menyambungkan simulasi lokal ke sesi server atau memverifikasi skor melalui replay. Daftar bukti playtest dan pekerjaan MVP yang masih terbuka ada di [docs/TODO-MVP.md](docs/TODO-MVP.md).

### PostgreSQL lokal

Gunakan database pengembangan yang terisolasi. Contoh berikut memakai kredensial lokal dari `docker-compose.yml`; jangan gunakan nilai tersebut untuk produksi.

```powershell
docker compose up -d postgres
Copy-Item server/.env.example server/.env
```

Tambahkan `STORE=prisma` pada `server/.env` dan sesuaikan `DATABASE_URL` di file yang sama. Ketika dijalankan lewat workspace, server memakai `server/.env` jika file itu ada; file tersebut juga dibaca Prisma CLI. Jika `server/.env` tidak ada, server dapat memakai `.env` root. Setelah PostgreSQL siap:

```bash
npm run prisma:generate
npm run prisma:deploy
npm run prisma:seed
npm run dev
```

`prisma:deploy` menerapkan migrasi yang ada pada database yang dikonfigurasi. Seed membuat akun demo dan bank soal; lihat `server/prisma/seed.ts` sebelum menggunakannya. Bank soal juga disemai secara idempoten saat store kompetitif Prisma dimulai. Catatan pengujian dan keterbatasan database ada di [docs/DB-TESTING.md](docs/DB-TESTING.md).

## Pemeriksaan dan pengujian

```bash
npm run typecheck
npm run build
npm test                         # tes backend; tidak menjalankan tes client
npm test -w @sanmar/client       # tes gameplay dan fisika client
```

Tes tambahan yang tersedia:

```bash
npm run test:online -w @sanmar/client
npm run test:competitive-client -w @sanmar/client
npm run test:competitive-pwa -w @sanmar/client
npm run test:integration         # PostgreSQL; membutuhkan DATABASE_URL untuk menjalankan suite DB
```

Untuk smoke test API, jalankan server pada terminal lain lalu jalankan `npm run smoke` di PowerShell. Skrip mencakup registrasi, login, sesi, action, skor, leaderboard, dan profil. Tes API/client otomatis tidak membuktikan permainan lokal sudah terhubung ke skor online, dan tes berbasis simulasi tidak menggantikan pengujian browser/perangkat.

Untuk meninjau PWA, jalankan `npm run build` lalu `npm run preview -w @sanmar/client`. Service worker tidak diregistrasi pada Vite dev server. Deployment service worker memerlukan HTTPS atau localhost yang didukung browser; worker tidak menyimpan respons `/api`.

## API dan kontrak integrasi

API menggunakan prefix `/api`, envelope `{ data, meta }` atau `{ error, meta }`, `meta.apiVersion = 1`, serta header `x-request-id`. Detail endpoint dan payload tersedia di [OpenAPI](docs/api/openapi.yaml).

| Kelompok | Fungsi utama |
| --- | --- |
| `/api/auth/*`, `/api/player/*` | Akun, autentikasi, profil, dan snapshot tower. |
| `/api/game/sessions/*`, `/api/scores*` | Sesi, action log, snapshot, dan kandidat skor. |
| `/api/leaderboard/*` | Leaderboard dan posisi pemain. |
| `/api/quiz/*`, `/api/challenges*` | Quiz dan challenge asynchronous. |
| `/api/powerups*`, `/api/events*`, `/api/rewards*` | Katalog, inventori, aktivasi, event, dan reward. |
| `/api/realtime/ticket`, `/api/realtime` | Tiket dan koneksi WebSocket. |

Gunakan tipe dan schema dari `@sanmar/shared` dan interface [ApiClient](client/src/services/ApiClient.ts). Kirim `Idempotency-Key` untuk operasi sesi, action, skor, snapshot, dan finish; retry memakai key dan payload yang sama. `currentHeightM` berasal dari snapshot dan dapat berbeda dari skor leaderboard.

## Struktur proyek

```text
client/          Aplikasi Vite/Phaser, gameplay, UI, API/socket client, tes
server/          API Fastify, domain backend, store, Prisma, tes
shared/          Tipe, schema, ruleset, konstanta, dan fixture bersama
docs/            OpenAPI, ADR, handoff, status, dan catatan pengujian
scripts/         Skrip smoke test
```

## Dokumen tim

- [PRD](SANMAR%20UP%20PRD.md), [kontrak kerja dan integrasi](KONTRAK-KERJA-DAN-INTEGRASI.md), dan [jobdesk/to-do](JOBDESK-DAN-TODO.md).
- [Instruksi kontributor dan agen](AGENTS.md), termasuk perintah pemeriksaan wajib.
- [Pemeriksaan integrasi gameplay](docs/PEMERIKSAAN-INTEGRASI-D2.md), [review fisika](docs/REVIEW-PHYSICS-MATTER.md), dan [status backend](docs/STATUS-BACKEND-2026-12-11.md).
- [Handoff gameplay](docs/HANDOFF-D2.md), [backend](docs/HANDOFF-D4.md), dan [kompetitif](docs/HANDOFF-D5.md). Dokumen historis dapat tertinggal dari kode; periksa implementasi dan riwayat Git saat menentukan status.

Lisensi: [MIT](LICENSE).
