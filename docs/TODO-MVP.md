# Sisa jobdesk khusus MVP

**Cakupan:** MVP permainan tiga nyawa dan quiz sesuai [arah produk terbaru](KEPUTUSAN-PRODUK.md#arah-mvp-terbaru--tiga-nyawa-dan-quiz). Playtest lokal adalah tahap awal; kompetisi berhadiah membutuhkan integrasi online dan replay yang disebut di bawah. Checklist terbuka berarti penerimaan/bukti belum lengkap, bukan otomatis berarti fiturnya belum ada.

## Yang masih harus dituntaskan

- [ ] **P0 — Playtest physics dan aturan ronde (D1 + D2 + D3):** jalankan sesi penuh dengan tujuh bentuk, gerak, rotasi, drop, landing, collapse parsial, collapse total, rebuild dan best lokal. Periksa collider terhadap sprite, rotasi, kontak, tepi board, foundation dan kamera. Tentukan dan uji kapan kejadian jatuh mengurangi nyawa serta bagaimana permainan berlanjut dengan struktur tersisa. Catat bug dan hasil yang disepakati.
- [ ] **P0 — Tiga nyawa dan akhir sesi (D1 + D2 + D3):** mulai dengan tiga nyawa; uji jatuh, pengurangan nyawa, pencegahan pengurangan berulang untuk kejadian yang sama, pilihan saat nyawa habis, dan mulai ulang dari awal. Sepakati perilaku jatuh beberapa balok, collapse total dan balok aktif.
- [ ] **P1 — Quiz untuk lanjut (D2 + D3 + D4 + D5):** saat nyawa habis tawarkan quiz atau mulai ulang; server memvalidasi beberapa soal, mencatat hasil dan menegakkan batas penggunaan per periode. Uji berhasil, gagal, kedaluwarsa, retry, pengulangan dan kelanjutan pada titik yang sama. Tetapkan jumlah soal, ambang benar, nyawa setelah berhasil, waktu dan batas penggunaan sebelum implementasi final.
- Status implementasi latihan: layar game over dapat membuka quiz setelah login,
  dengan sesi aktif server, batas satu kali per jam, tiga jawaban benar dan
  15 detik per soal. Hasil lulus diklaim sekali sebelum gameplay melanjutkan
  dengan satu nyawa dan mempertahankan state lokal. Sesi tersebut belum
  membuktikan state gameplay atau jumlah nyawa; hasil quiz belum menjadi bukti
  replay kompetitif. Alur visual end-to-end dan PostgreSQL masih perlu diuji.
- Aturan sementara: satu atau lebih balok yang hilang dalam satu langkah update
  mengurangi satu nyawa; balok yang hilang pada update berbeda dihitung terpisah.
  Definisi kejadian dan perlakuan collapse total masih perlu disepakati.
- [ ] **P1 — Kompetisi berhadiah (D1 + D2 + D3 + D4 + D5):** pakai seed dan versi sesi dari server; rekam input dan hasil quiz untuk replay server. Hanya skor yang lolos replay masuk leaderboard kompetisi; pisahkan skor lama tanpa bukti replay. Ukur konsistensi lintas perangkat, putuskan kategori pemain yang memakai quiz, dan tetapkan aturan hadiah serta kriteria rilis.
- [ ] **P0 — Kalibrasi dan kasus tepi (D1 + D2):** ukur gravitasi/friction, respons balok, ambang stabil, timeout settling 3 detik, batas collapse awal 1,5 m, serta transisi current height/best. Nilai saat ini baseline; sesuaikan hanya dengan hasil playtest dan perbarui ruleset/fixture yang terdampak.
- [ ] **P0 — Balok keluar board dan feedback (D1 + D2 + D3):** validasi animasi jatuh sekitar 0,5 detik di kiri/kanan, pastikan input berikutnya dan status ronde tidak membingungkan, dan tampilkan alasan timeout/collapse dengan benar. Sediakan perilaku yang tetap terbaca saat reduced motion aktif.
- [ ] **P0 — Kontrol dan perangkat (D3, dengan D1/D2):** uji tombol sentuh dan keyboard/mouse untuk gerak, putar, drop, pause, lanjut, rebuild; pastikan tidak ada input ganda dan feedback penolakan jelas. Uji layout portrait di ponsel kecil, ponsel umum, tablet dan desktop; catat perangkat, browser, ukuran layar, serta masalah safe area/orientasi.
- [ ] **P0 — Aksesibilitas dan presentasi (D3):** validasi fokus keyboard, nama kontrol untuk pembaca layar, kontras/ukuran teks, status yang tidak hanya memakai warna/suara, audio aktif/nonaktif, serta reduced motion. Pastikan status tinggi, best lokal, balok berikutnya, jeda dan akhir ronde terbaca.
- [ ] **P0 — Penerimaan bersama:** D1 + D2 + D3 menyelesaikan satu sesi lokal dari mulai sampai restart pada perangkat sasaran, lampirkan screenshot/rekaman dan catatan hasil; dokumentasikan bug tersisa dan pemiliknya. Jangan menyatakan P0 diterima sebelum gerbang ini disetujui.
- [ ] **Rilis MVP — build dan cara menjalankan:** ikuti pemeriksaan wajib repo (`npm install`, `npm run typecheck`, `npm run build`, `npm test`, `npm test -w @sanmar/client`) dan smoke test lokal; catat perangkat/jaringan yang tidak diuji. Uji instalasi/update/offline PWA hanya jika PWA termasuk target rilis yang disetujui.

## Sudah tersedia di checkout, tetap perlu penerimaan visual

- Board lokal 10 sel × 40 world-pixel, foundation selebar board, dan tepi tanpa collider dinding fisik.
- Tujuh bentuk dari geometri sel bersama; collider Matter memakai empat sel dan fixed-step 60 Hz.
- Gameplay lokal: gerak, rotasi, drop, generator ber-seed, tinggi, kamera, current height, best lokal, pause/resume dan rebuild. Best lokal disimpan di `localStorage`.
- Kerangka UI responsif, kontrol sentuh berupa tombol, kontrol keyboard, feedback, audio opsional, serta animasi departure 500 ms sudah ada.

Pernyataan di atas adalah temuan kode, bukan bukti lulus playtest atau dukungan semua perangkat. Tes lokal dapat dilakukan sebelum integrasi server; MVP kompetisi berhadiah tetap memerlukan akun, sesi online, quiz, replay dan leaderboard yang tervalidasi. Jangan tampilkan data demo sebagai terverifikasi.

## Di luar daftar MVP

Ketapel/challenge, power-up, view menara pemain lain dan event gameplay ditunda dari MVP. Pekerjaan lain dikelola di [sisa pekerjaan D1–D5](TODO-SISA-D1-D5.md); rencana review API/database dan pengukuran ada di [Rencana Integrasi dan Pengukuran](RENCANA-INTEGRASI-DAN-PENGUKURAN.md).
