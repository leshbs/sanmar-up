# To-do D3 — UI/UX dan Mobile Experience

**Baseline:** checkout `f6b3a6c`, 11 Desember 2026. Lihat [daftar lintas tim](TODO-SISA-D1-D5.md) untuk dependensi dan gerbang integrasi. Kotak menandai pekerjaan yang masih harus dibuktikan, bukan klaim keadaan branch/PR lain.

**Sudah ada di checkout:** Vite/Phaser, scene dan HUD, kontrol tombol/keyboard, pause/rebuild, best lokal, aset visual, UI akun/leaderboard dan preview snapshot, serta shell PWA. Gameplay memakai D2 dan `MatterPhysicsPort`; adapter API kompetitif dan `SocketClient` sudah ada, sedangkan layar kompetitif masih memakai mock. Visual belum diverifikasi langsung pada browser/perangkat dalam sesi integrasi aset.

## P0 — permainan lokal

- [ ] Uji tujuh bentuk dan posisi/rotasi sprite terhadap collider, batas board dan foundation pada fisika Matter yang sudah terhubung. **Review:** D1/D2; selesai bila sesi lokal lengkap terbukti di perangkat.
- [ ] Uji kontrol sentuh, keyboard/mouse, input ganda, penolakan, pause/resume, collapse/rebuild dan best lokal; perbaiki masalah yang ditemukan. Sertakan browser, viewport dan screenshot/rekaman.
- [ ] Periksa layout portrait ponsel kecil, tablet dan desktop; kontras, ukuran sentuh, fokus keyboard, reduced motion, feedback dan keterbacaan. Ukur performa dan sepakati target dengan tim.
- [ ] Lengkapi feedback visual/audio dan pengaturan sesuai hasil playtest; audio saat ini hanya nada sintetis dan toggle.

## P1 — online

- [ ] Hubungkan permainan ke sesi/seed/ruleset D4, action log, score dan snapshot D2, finish serta pemulihan sesi; retry memakai idempotency key dan body yang sama. Jangan kirim skor offline sebagai verified.
- [ ] Uji UI akun, konflik sesi, leaderboard/pagination, status pending/verified/rejected, current vs best, snapshot active chunk, error, offline dan reconnect terhadap server. **Dependensi:** D2/D4; selesai bila alur P1 lintas tim lulus.

## P2 — kompetitif

- [ ] Bersama D4/D5 gunakan method `ApiClient` yang sudah ada untuk UI target → quiz empat pilihan → hasil → challenge → inbox/ack, termasuk expiry, retry dan error; pastikan mock sesuai interface. Jawaban ditentukan server.
- [ ] Ganti contoh mock inventory, power-up, event, reward dan notifikasi dengan data server; tampilkan state kosong, loading, error, cooldown dan unavailable. Efek hanya diterapkan melalui gameplay setelah diotorisasi server.
- [ ] Sambungkan `SocketClient` yang sudah ada ke UI bersama D5; pastikan reconnect/backoff berjitter dan pengambilan ulang HTTP. Uji pengguna offline, pesan terlewat/duplikat dan pemulihan.

## PWA dan aset

- [ ] Uji instalasi, offline setelah cache, update, reconnect dan aksesibilitas pada browser/perangkat nyata; manifest dan service worker sudah ada, bukan bukti dukungan seluruh platform.
- [ ] Tinjau aset dengan D1/D2, lengkapi aset feedback dan audio yang diperlukan, cek hak pakai dan integrasikan ikon yang relevan; logo SANMAR hanya untuk identitas di luar game. Acuan: [panduan desain](PANDUAN-DESAIN-D3.md).

Untuk issue/PR dan verifikasi bersama gunakan [daftar lintas tim](TODO-SISA-D1-D5.md). Jangan centang hanya karena mock atau unit test lulus.
