# Sisa pekerjaan D1–D5 — SANMAR UP!

**Baseline:** checkout `d07ea3c`, diperiksa 11 Desember 2026 melalui kode dan git log. Daftar ini mencatat pekerjaan tersisa dan verifikasi, bukan status semua branch/PR. P0 = gameplay lokal; P1 = online; P2 = kompetitif. Tugas lintas domain memerlukan kesepakatan dan review pemilik terkait.

**Kondisi saat ini:** D2 dan UI D3 sudah ada, tetapi [D2Adapter](../client/src/game/D2Adapter.ts) memakai `FakePhysicsPort`. Core D4 dan modul D5 ada di server; client online belum menghubungkan gameplay ke skor dan layar kompetitif masih mock. Backend power-up/reward memakai store memory meski `STORE=prisma`. Lihat [D2](HANDOFF-D2.md), [D4](HANDOFF-D4.md), [D5](HANDOFF-D5.md); handoff lama dapat memuat status historis.

## D1 — physics dan determinisme

- [ ] **P0:** cek branch/PR D1 dengan pemilik; integrasikan atau implementasikan adapter `PhysicsPort` Matter berdasarkan kontrak bersama. Jangan menyimpulkan pekerjaan branch lain tidak ada.
- [ ] **P0:** cocokkan tujuh collider dengan `SHAPE_CELLS`, anchor, satuan, board dan foundation; uji posisi/render termasuk rotasi dan tepi board bersama D2/D3.
- [ ] **P0:** uji gerak, rotasi +90° ditolak saat overlap/out-of-bounds, drop sekali, kontak foundation/balok, objek keluar area dan stabilisasi. D2 memiliki fixed tick; hindari double-step.
- [ ] **P1/P2:** sepakati determinisme, seed/replay dan test vector dengan D2/D4; dukung operasi fisika untuk efek yang disepakati D2/D5 dan kalibrasi parameter. **Selesai:** contract test dan demo fisika nyata terintegrasi lulus.

## D2 — gameplay, tower, kamera

- [ ] **P0:** sambungkan `GameplayEngine` ke port D1; sepakati board/foundation/cell dan ambang settling/collapse, lalu uji kontak, tinggi, bagian lepas, timeout, rebuild, kamera dan best yang tidak turun.
- [ ] **P1:** integrasikan snapshot active chunk serta revisi naik/turun/kosong dan action/seed untuk sesi online dengan D3/D4; uji batas chunk dan pemulihan.
- [ ] **P2:** bersama D1/D5 petakan efek yang belum didukung (termasuk magnet, special block dan precision drop bila dipilih), durasi, stacking, duplikasi dan pemulihan crash; jangan mengubah verified best.
- [ ] **P2:** sepakati ruleset dan leaderboard terpisah untuk event gameplay dengan D4/D5; kalibrasi efek lewat playtest. **Selesai:** fake dan physics nyata lulus tes serta acceptance integrasi terkait.

## D3 — UI/UX dan mobile

- [ ] **P0:** integrasikan physics nyata dan verifikasi sprite/collider, kontrol sentuh/keyboard, state dan feedback; uji ponsel kecil, tablet, desktop dan aksesibilitas.
- [ ] **P1:** sambungkan permainan ke sesi, action, skor dan snapshot; uji pending/verified/rejected, error, retry, offline/reconnect dan leaderboard bersama D2/D4.
- [ ] **P2:** implementasikan UI quiz/challenge/inbox; ganti mock inventory/power-up/event/reward dengan adapter dan socket yang disepakati, termasuk efek sah dan pemulihan.
- [ ] **Rilis:** uji PWA, performa dan aset pada perangkat nyata; catat bukti. Rincian dan kriteria: [to-do D3](TODO-D3-UI-UX.md).

## D4 — backend core dan integrasi

- [ ] **P1:** bersama D2/D3 integrasikan sesi, action log, idempotensi, skor dan snapshot; uji dua akun, retry, konflik, revisi dan recovery end-to-end. Hanya verified masuk leaderboard.
- [ ] **P1:** jalankan migrasi/seed dan `npm run test:integration` pada PostgreSQL nyata; dokumentasikan hasil, rollback dan batasnya. Handoff melaporkan pengujian DB belum dilakukan di mesin tersebut; status lingkungan lain perlu diverifikasi.
- [ ] **Rilis:** tinjau verifikasi skor dasar dan ancaman bersama D1/D2; tentukan apakah replay diperlukan, bukan mengklaim anti-cheat penuh. Periksa keamanan deployment, secret, cookie/CORS, observabilitas dan batas beban.
- [ ] **Skala:** evaluasi Redis, rate limit dan cache leaderboard berdasarkan kebutuhan; belum aktif di runtime. Koordinasikan perubahan shared/API, OpenAPI dan migrasi lintas domain dengan reviewer terdampak.
- [ ] **P2:** sepakati ruleset/leaderboard event gameplay dan jalur notifikasi leaderboard/tower bersama D2/D5; uji isolasi skor dan otorisasi.

## D5 — sistem kompetitif dan realtime

- [ ] **P2:** hubungkan client D3 ke API quiz/challenge, ticket dan WebSocket; uji dua akun, expiry, cooldown, retry, ack, offline/reconnect, deduplikasi serta event privat. Terapkan efek melalui D2 sesuai otorisasi server.
- [ ] **P2:** lengkapi OpenAPI/fixture untuk power-up, event dan reward; sinkronkan schema, adapter client dan dokumentasi dalam PR kontrak bersama D4/D3.
- [ ] **Rilis:** buat adapter PostgreSQL/transaksi untuk `PowerUpStore` dan `RewardStore`, integrasikan dengan D4 dan uji persistensi/restart serta konkurensi. Saat ini keduanya memory-only, termasuk saat core memakai Prisma.
- [ ] **P2:** putuskan bagaimana reward power-up menambah inventory; saat ini klaim melaporkan power-up tetapi belum menambah stok. Uji claim idempoten sampai inventory benar-benar berubah.
- [ ] **P2:** sepakati stacking, recovery/crash, kalibrasi dan efek gameplay dengan D1/D2/D4; buat event gameplay hanya setelah ruleset dan leaderboard terpisah tersedia. Ganti tanggal event placeholder sebelum playtest.
- [ ] **Rilis:** jalankan tes PostgreSQL quiz/challenge dan migrasi pada DB nyata; tinjau keamanan socket/ticket dan strategi event pada deployment lebih dari satu proses.

## Gerbang bersama dan cara kerja

- [ ] **P0:** D1+D2+D3 memainkan sesi lokal dengan tujuh bentuk, kontrol, stabilisasi, tinggi, kamera, pause dan rebuild; bukti perangkat dan browser dicatat.
- [ ] **P1:** register/login → sesi → aksi → skor pending/verified → leaderboard → snapshot; uji current turun tanpa menurunkan best, retry dan dua akun.
- [ ] **P2:** dua akun menjalankan quiz → challenge → inbox offline/reconnect → efek sah → ack, lalu uji power-up/event/reward, expiry, duplikasi dan isolasi ruleset.
- [ ] Buat issue terpisah dengan owner, prioritas, dependensi, acceptance criteria, fixture dan bukti. Gunakan [template issue](../.github/ISSUE_TEMPLATE/feature.md) atau [perubahan kontrak](../.github/ISSUE_TEMPLATE/contract-change.md), branch pendek dan [template PR](../.github/pull_request_template.md). Review pemilik domain dan konsumen terdampak; jangan asumsikan branch protection/CI sudah aktif.
- [ ] Sebelum menyatakan selesai jalankan `npm install`, `npm run typecheck`, `npm run build`, `npm test`, tes client relevan, serta `npm run dev` dan `npm run smoke`; jalankan tes DB ketika tersedia. Catat kegagalan dan uji manual yang belum dilakukan.

Acuan: [jobdesk awal](../JOBDESK-DAN-TODO.md), [kontrak](../KONTRAK-KERJA-DAN-INTEGRASI.md), [PRD](../SANMAR%20UP%20PRD.md), [AGENTS.md](../AGENTS.md).
