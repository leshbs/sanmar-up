# Sisa pekerjaan SANMAR UP!

**Acuan:** commit `f6b3a6c` dan perubahan yang belum di-commit pada 11 Desember 2026; tidak mewakili seluruh branch/PR. P0 = gameplay lokal, P1 = online, P2 = kompetitif. Kotak kosong berarti pekerjaan atau bukti penerimaan masih diperlukan.

Gameplay sudah menggunakan Matter; client memiliki adapter API kompetitif dan socket, tetapi gameplay belum terhubung ke sesi online dan layar kompetitif masih mock. Beberapa perubahan dokumentasi/API masih dalam working tree dan memerlukan review sebelum dianggap final.

## 1. Berkaitan dengan database

- [ ] **P1:** siapkan PostgreSQL uji terisolasi; jalankan migrasi, seed, dan `npm run test:integration` untuk core serta quiz/challenge. Catat hasil, backup, restore, dan uji rollback pada salinan terpisah.
- [ ] **Rilis:** buat adapter PostgreSQL dan transaksi untuk `PowerUpStore` dan `RewardStore`; uji persistensi setelah restart, konkurensi dan integrasi `STORE=prisma`. Keduanya saat ini masih memakai memory.
- [ ] **P2:** hubungkan klaim satu charge precision drop atau slow motion ke inventory dengan batas awal tiga per jenis; uji claim idempoten, termasuk request bersamaan.
- [ ] **P1:** rancang dan uji persistensi yang dibutuhkan untuk pemulihan sesi dan antrean retry setelah reload; snapshot tampilan bukan state fisika atau bukti skor.
- [ ] **Skala:** ukur leaderboard dan akses database; pertimbangkan indeks/cache dan Redis sesuai hasil. Rate limit, tiket dan transport event masih per proses; uji konsistensi dan ketahanan sebelum multi-instance.

## 2. Berkaitan dengan kesepakatan

Rincian yang telah disepakati: [keputusan produk](KEPUTUSAN-PRODUK.md). Perubahan PRD/kontrak, API dan schema masih memerlukan implementasi serta review.

- [ ] **P0:** kalibrasi parameter fisika melalui playtest bersama physics, gameplay dan UI; kunci nilai final berdasarkan hasilnya.
- [ ] **P1:** rinci protokol sesi/recovery sesuai keputusan: format data dan checkpoint, urutan input pada tick yang sama, retry, kompatibilitas serta penanganan crash.
- [ ] **P1:** tentukan format replay, toleransi numerik dan test vector lintas perangkat. Skor kompetitif harus pending sampai replay lolos; pemeriksaan saat ini masih dasar.
- [ ] **P2:** kalibrasi besaran tiga efek awal, frekuensi reward dan batas stok lewat playtest; efek lanjutan tetap ditunda sampai detail perilaku dan physics disepakati.
- [ ] **P2:** rinci otorisasi notifikasi dan data refetch, serta implementasi ruleset dan leaderboard event yang terpisah.
- [ ] **Rilis:** tetapkan target aksesibilitas, perangkat/browser, performa, kapasitas dan keamanan berdasarkan pengukuran; sepakati perubahan shared/API/migrasi melalui review pemilik dan konsumen terdampak.

## 3. Lainnya

- [ ] **P0:** selaraskan board 10 sel, jatuh di luar board, collapse parsial dan akhir ronde; uji sesi Matter lengkap, sprite/collider, kamera, timeout dan best. Pastikan tidak ada double-step; catat bukti visual.
- [ ] **P0:** uji dan perbaiki kontrol sentuh/keyboard, input ganda, feedback, audio, aksesibilitas dan layout pada ponsel kecil, tablet dan desktop.
- [ ] **P1:** hubungkan gameplay ke sesi/seed server, action log, score, finish dan snapshot active chunk; uji perubahan chunk naik/turun/kosong, retry idempoten, konflik dan recovery bersama backend. Hanya skor verified masuk leaderboard.
- [ ] **P1:** implementasikan replay server dan pertahankan skor kompetitif pending sampai lolos; jika recovery tidak aman atau versi tidak kompatibel, tutup sesi dengan penjelasan tanpa mengklaim verifikasi.
- [ ] **P1:** uji alur dua akun dari registrasi/login hingga skor, leaderboard dan snapshot, termasuk pending/rejected, current height turun, error, offline dan reconnect.
- [ ] **P2:** buat UI target, quiz, challenge, inbox dan ack; ganti mock inventory/power-up/event/reward dengan data server. Sambungkan socket ke UI dan refetch HTTP; uji expiry, cooldown, duplikasi, event privat dan reconnect.
- [ ] **P2:** implementasikan efek yang disepakati melalui port gameplay berdasarkan otorisasi server; uji batas satu power-up, expiry, recovery dan perlindungan verified best. Implementasikan event gameplay setelah ruleset/leaderboard terpisah tersedia; ganti tanggal placeholder sebelum playtest.
- [ ] **Rilis:** tinjau keamanan deployment (secret, HTTPS, cookie/CORS, CSRF dan proxy), ketahanan idempotensi lintas proses/crash, socket/ticket, observabilitas dan uji beban.
- [ ] **Rilis:** uji instalasi, update dan offline PWA pada perangkat nyata; tinjau aset, hak pakai, feedback dan audio. Lampirkan screenshot/rekaman dan hasil pengukuran.
- [ ] **Dokumen dan validasi integrasi:** jalankan rencana review kontrak/API/migrasi, pengukuran perangkat/jaringan, aksesibilitas, kapasitas, dan keamanan di [Rencana Integrasi dan Pengukuran](RENCANA-INTEGRASI-DAN-PENGUKURAN.md). Catat hasil aktual, bukti, pemilik, reviewer, dan keputusan; item tanpa bukti/review tetap terbuka.
- [ ] Buat issue terfokus dengan owner, prioritas, dependensi, acceptance criteria dan bukti; gunakan [template issue](../.github/ISSUE_TEMPLATE/feature.md), [perubahan kontrak](../.github/ISSUE_TEMPLATE/contract-change.md) dan [template PR](../.github/pull_request_template.md). Minta review pemilik serta konsumen terdampak.
- [ ] Sebelum menyatakan selesai jalankan `npm install`, `npm run typecheck`, `npm run build`, `npm test`, tes client relevan serta smoke test dengan server berjalan. Catat hasil dan keterbatasan uji.

Acuan: [jobdesk awal](../JOBDESK-DAN-TODO.md), [kontrak](../KONTRAK-KERJA-DAN-INTEGRASI.md), [PRD](../SANMAR%20UP%20PRD.md), [rincian UI](TODO-D3-UI-UX.md), [status backend](STATUS-BACKEND-2026-12-11.md), [pemeriksaan gameplay](PEMERIKSAAN-INTEGRASI-D2.md), dan [review fisika](REVIEW-PHYSICS-MATTER.md).
