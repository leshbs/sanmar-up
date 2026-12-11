# Keputusan produk dan integrasi

**Status: disepakati tim**, berdasarkan konfirmasi pengguna dalam percakapan ini. Kesepakatan belum merupakan bukti implementasi atau review PR. Angka yang disebut sebagai baseline/playtest masih perlu dikalibrasi; pembaruan PRD, kontrak, schema dan API tetap melalui review pemilik serta konsumen terdampak.

## P0 — arah permainan dan physics

- Mode standar santai, *easy to learn, hard to master*: pemain punya waktu membidik; penempatan dan keseimbangan menentukan hasil.
- Board selebar **10 sel**, tanpa dinding fisik. Blok keluar board jatuh dengan animasi sederhana sekitar **0,5 detik**. Foundation selebar board; ukuran awal **40 world-pixel per sel**, visual dan collider selaras.
- Simulasi **60 tick/detik**; gravitasi dan friction saat ini menjadi baseline untuk kalibrasi. Settling memakai ambang gerak saat ini dan timeout **3 detik**; tampilkan status bergerak dan penanganan timeout yang jelas.
- Ambang awal collapse **1,5 m**. Jika struktur stabil masih terhubung ke foundation, permainan berlanjut dengan tinggi saat ini yang disesuaikan dan rekor terbaik ronde tetap tersimpan. Ronde berakhir jika seluruh struktur yang terhubung hilang; pemain dapat langsung mencoba lagi.
- D1/D2/D3 melakukan playtest collider, kontrol, kestabilan, collapse dan keterbacaan; nilai final dikunci setelah disepakati.

## P1 — sesi, recovery dan skor

- Server menentukan seed, versi ruleset dan versi engine saat sesi dibuat; versi tidak berubah selama sesi. Catat input berdasarkan nomor urut dan tick dengan aturan tetap untuk input pada tick yang sama.
- Simpan seed, versi, input diterima, status generator, checkpoint fisika (termasuk posisi dan kecepatan), skor dan efek aktif. Retry operasi yang sama memakai idempotency key yang sama dan tidak membuat efek/transaksi ganda.
- Setelah crash, pulihkan checkpoint kompatibel dan input yang diterima. Jika state tidak dapat dipastikan atau engine/ruleset lama tidak tersedia, akhiri sesi kompetitif dengan penjelasan tanpa mengklaim skor terverifikasi; pemain dapat memulai sesi baru.
- Simpan seed, versi, input/tick dan aktivasi efek berotorisasi untuk replay server. Skor kompetitif tetap **pending** sampai replay lolos; pemeriksaan dasar saat ini tidak menjamin keamanan dari kecurangan.
- Tentukan toleransi posisi/sudut melalui pengukuran lintas perangkat; urutan blok, collapse dan skor harus sesuai kriteria yang disepakati. Jika konsistensi tidak cukup, tunda kompetisi berhadiah sampai solusinya siap.

## P2 — efek, reward dan event

- Uji awal **gravity modifier**, **slow motion** dan **precision drop**; mode standar tetap dapat dimainkan tanpa power-up. Maksimal satu power-up aktif; aktivasi lain ditolak sampai berakhir, tanpa stacking atau perpanjangan otomatis.
- Awal playtest: slow motion dan gravity modifier masing-masing **5 detik waktu permainan**, precision drop **satu penempatan**; besaran dikalibrasi bersama.
- Setiap aktivasi memiliki ID unik dan retry mengembalikan hasil sama. Setelah crash, client menyelaraskan aktivasi, sisa durasi dan status penerapan dengan server sebelum lanjut.
- Tunda magnet, special block dan modifier stabilitas sampai perilaku, durasi, interaksi dan physics disepakati; special block wajib tercatat dalam replay jika kelak diaktifkan.
- Reward playtest memberi **1 charge** precision drop atau slow motion; stok awal maksimal **3 per jenis**. Frekuensi reward dan batas stok dikalibrasi dari data.
- Event gameplay memakai ruleset dan leaderboard terpisah dari standar; tampilkan aturan, durasi dan reward sebelum ikut. Notifikasi leaderboard/tower mengikuti hak akses; client refetch setelah reconnect.

## Rilis dan integrasi

- Awal: dukung keyboard dan sentuh, informasi penting terbaca, dan status/hasil dapat diakses. Target aksesibilitas serta browser/perangkat rinci ditentukan bersama dari sasaran pemain.
- Ukur frame rate, respons input, jaringan buruk dan recovery pada perangkat sasaran; tetapkan kapasitas serta target keamanan dari hasil uji dan perkiraan jumlah pemain.
- Perubahan shared, API dan migrasi direview pemilik dan konsumen terdampak. P0 diterima setelah playtest lintas physics, gameplay dan UI; kompetisi berhadiah menunggu verifikasi memadai.

## Perbedaan implementasi yang perlu ditangani

- Demo telah diselaraskan ke **400 px / 10 sel** dengan sel 40 px pada scene, kamera dan foundation. Implementasi menggunakan 60 tick/detik, timeout 3 detik dan ambang collapse 1,5 m sebagai baseline; masih perlu playtest pada perangkat nyata.
- Collapse parsial dengan struktur valid yang tersisa kini tidak langsung mengakhiri ronde; penanganan jatuh di luar board, simulasi gerak sementara dan akhir ronde masih memerlukan implementasi/validasi dengan Matter pada perangkat nyata.
- Server saat ini dapat langsung memberi status `verified` setelah pemeriksaan dasar; replay server dan recovery checkpoint kompatibel belum tersedia. Perubahan ini memerlukan kontrak/migrasi dan rencana kompatibilitas.
- `precision_drop` belum didukung; durasi berbasis waktu permainan, satu efek tanpa stacking, pemulihan efek dan stok reward membutuhkan implementasi dan uji lintas domain.
