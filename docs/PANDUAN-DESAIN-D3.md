# Panduan desain dan kebutuhan aset — SANMAR UP!

**Status:** rancangan awal untuk review D3 dan tim.  
**Acuan:** [PRD](../SANMAR%20UP%20PRD.md), [kontrak integrasi](../KONTRAK-KERJA-DAN-INTEGRASI.md), dan [to-do D3](TODO-D3-UI-UX.md). Warna dan ukuran berikut adalah titik awal prototipe, bukan klaim sudah diuji.

## Arah visual

Minimalis, ceria dan bold: bentuk sederhana, siluet tegas, warna hijau yang segar, serta pencahayaan toon/cel-shaded dengan bidang warna yang jelas. Gameplay tetap menjadi fokus; hindari detail, efek, atau dekorasi yang menyulitkan pemain membaca posisi balok. Animasi singkat dan responsif.

Logo SANMAR dipakai hanya sebagai identitas di luar game; jangan letakkan pada arena, balok, HUD, atau elemen permainan. Lokasi identitas yang tepat dan file logo resmi perlu dikonfirmasi sebelum dipakai; jangan menggambar ulang logo resmi tanpa sumbernya.

## Warna dan tipografi

| Token | Warna usulan | Kegunaan |
| --- | --- | --- |
| `green-primary` | `#016B09` | Aksi utama dan elemen identitas antarmuka |
| `green-secondary` | `#3B8B50` | Bidang sekunder dan variasi hijau |
| `green-light` | `#DDF2D8` | Latar lembut dan highlight |
| `ink` | `#14291A` | Teks utama dan outline gelap |
| `surface` | `#FFFFFF` | Kartu, dialog, dan permukaan konten |
| `background` | `#F3F8EF` | Latar umum |
| `accent` | `#FFC943` | Aksen ceria, preview dan pencapaian |
| `danger` | `#B42318` | Kesalahan dan aksi destruktif |

Gunakan warna secara hemat: hijau sebagai warna dominan, kuning untuk penekanan terbatas, dan warna balok yang cukup berbeda satu sama lain serta dari arena. Uji kontras teks/ikon terhadap latar pada perangkat nyata; jangan menyampaikan status hanya dengan warna. `pending`, `verified`, dan `rejected` harus disertai teks/ikon yang jelas.

Usulan tipografi: sans-serif yang tebal dan ramah untuk judul/angka, dengan sans-serif yang mudah dibaca untuk teks. Mulai dengan font sistem agar tidak bergantung pada unduhan; font khusus baru dipilih setelah lisensi dan keterbacaan diuji. Usulan ukuran awal: teks 16 px, label 14 px, judul 24–32 px, tinggi utama 28–36 px; sesuaikan pada layar kecil tanpa memotong informasi.

## Bentuk, pencahayaan, dan gerak

- Balok memiliki siluet tetromino yang jelas, warna dasar rata, satu bidang terang dan satu bidang bayangan tegas; outline gelap konsisten dan sudut boleh sedikit membulat tanpa mengubah batas bentuk yang harus terbaca.
- Definisi bentuk dan anchor harus mengikuti sumber bersama yang disepakati D1/D2. Visual, rotasi, dan collider harus cocok; highlight, bayangan, dan outline tidak boleh menyesatkan tentang area collision.
- UI memakai kartu bersudut membulat, outline sederhana, bayangan pendek dan tombol dengan label tegas. Hindari gradasi kompleks, kilau berlebihan, dan tekstur ramai.
- Gunakan transisi sederhana untuk tombol, pause, perubahan tinggi dan collapse. Sediakan opsi mengurangi gerak; animasi tidak boleh memperlambat respons kontrol atau mengaburkan posisi balok.

## Susunan layar

**Mobile portrait adalah rancangan utama.** Gunakan safe area perangkat dan ruang yang cukup untuk gameplay; tablet dan desktop menyesuaikan ukuran tanpa meregangkan arena secara tidak proporsional. Target awal area sentuh minimal 44 × 44 CSS px, lalu uji kenyamanan pada perangkat nyata.

| Layar | Susunan dan perilaku |
| --- | --- |
| Menu | Judul game, tombol Play paling menonjol, lalu leaderboard, profil dan pengaturan. Fitur P2 ditampilkan sesuai ketersediaan. |
| Gameplay | HUD ringkas di atas: tinggi saat ini, best lokal/terverifikasi, preview dan pause. Arena paling luas di tengah. Kontrol gerak, rotasi dan drop mudah dijangkau di bawah tanpa menutupi balok. |
| Pause/rebuild | Dialog jelas di atas arena; tombol lanjut atau rebuild dan informasi yang relevan. Personal best tetap dipertahankan. |
| Leaderboard/profil | Kartu ringkas dengan rank, nama, skor dan status; bedakan tinggi skor dari tinggi tower saat ini. Preview tower hanya active chunk. |
| Quiz/challenge | Soal dan empat opsi mudah disentuh, waktu/status jelas, kemudian hasil dan konfirmasi target. Gunakan respons server sebagai sumber kebenaran. |
| Loading/error/offline | Pesan singkat dan langkah berikutnya; sediakan state kosong, retry dan reconnect tanpa menjanjikan sinkronisasi skor offline. |

Untuk keyboard, sediakan fokus yang terlihat dan alternatif kontrol; setiap tombol berikon memiliki nama yang dapat dibaca. Uji ukuran teks, kontras, fokus dan kontrol sentuh pada mobile kecil, tablet dan desktop. Angka performa dan daftar browser final ditetapkan setelah pengukuran.

## Daftar aset yang dibuat manual

Daftar ini untuk seniman/desainer; belum ada aset yang dianggap selesai. Format merupakan usulan kerja: simpan sumber yang dapat diedit, ekspor SVG untuk ikon/UI yang sesuai dan PNG/WebP transparan untuk raster. Ukuran akhir dan atlas ditentukan setelah prototipe dan pengujian performa. Aset berulang harus konsisten dalam outline, arah cahaya dan palet.

### P0 — wajib untuk permainan lokal

- [ ] **Identitas judul game:** wordmark SANMAR UP!/TOWER UP! dan versi ringkas; konfirmasi nama tampilan sebelum final. Logo SANMAR resmi adalah aset terpisah di luar game.
- [ ] **Tujuh visual balok:** I, O, T, L, J, S, Z dan variasi warna yang konsisten; buat dari geometri bersama, bukan bentuk bebas. Sertakan preview yang memakai bentuk yang sama. Bila dirender dari geometri melalui kode, desainer cukup menyediakan panduan warna/material dan contoh tampilan, bukan tujuh sprite wajib.
- [ ] **Arena dan foundation:** latar sederhana, batas board dan foundation yang terbaca; pastikan batas visual selaras dengan aturan permainan.
- [ ] **UI gameplay:** ikon gerak kiri/kanan, rotasi, drop, pause, lanjut, rebuild, kembali, pengaturan, audio aktif/nonaktif; siapkan state normal, ditekan, fokus dan nonaktif sebagai aset atau aturan styling.
- [ ] **Feedback:** elemen visual sederhana untuk input ditolak, pencapaian best dan collapse/rebuild; sertakan alternatif tanpa animasi.
- [ ] **Audio:** efek rotasi, drop, sentuhan/penolakan, collapse dan best; musik menu/game serta kontrol volume dapat dibuat sesuai kebutuhan dan persetujuan tim. Sertakan sumber, format ekspor dan lisensi.

### P1 — akun dan kompetisi dasar

- [ ] Ikon profil, avatar default, leaderboard/rank, status verified/pending/rejected, koneksi/offline dan retry.
- [ ] Placeholder avatar dan tower kosong/rebuilding, serta ilustrasi kosong/error yang ringan dan terbaca.
- [ ] Ikon aplikasi PWA dan versi yang sesuai persyaratan platform yang diuji; siapkan master resolusi tinggi dan varian yang diperlukan setelah pengujian.

### P2 — kompetitif

- [ ] Ikon quiz, jawaban benar/salah, timer, target dan challenge/inbox.
- [ ] Ikon power-up, inventory, event, reward dan notifikasi setelah jenis serta kontrak fiturnya disepakati dengan D5.
- [ ] Visual efek sementara sesuai jenis yang benar-benar diotorisasi server; koordinasikan D2/D5 agar tidak menutupi arena atau memberi kesan mengubah skor.

## Handoff dan penerimaan aset

- [ ] Setiap aset memiliki nama, fungsi, prioritas, sumber editable, ekspor, ukuran, versi, pembuat dan lisensi. Jangan gunakan logo/font/audio pihak ketiga tanpa hak pakai yang jelas.
- [ ] Sertakan contoh dalam konteks mobile portrait, latar terang/gelap bila diperlukan, dan versi state komponen terkait.
- [ ] D1/D2 mereview kesesuaian visual balok dan collider; D3 mereview keterbacaan, responsivitas, aksesibilitas dan konsistensi. Catat perangkat/browser, screenshot dan hasil uji pada issue/PR.
- [ ] Review palet dan contoh cel-shading bersama tim sebelum memproduksi seluruh aset; keputusan visual, target aksesibilitas dan performa tetap dapat disesuaikan dari hasil prototipe.
