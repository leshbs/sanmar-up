# Jobdesk dan To-do List Developer — SANMAR UP!

**Acuan:** [PRD](SANMAR%20UP%20PRD.md) dan [Kontrak Kerja dan Integrasi](KONTRAK-KERJA-DAN-INTEGRASI.md).  
**Catatan status:** daftar di bawah adalah jobdesk/acceptance criteria awal, bukan pelacak status checkout terkini. Untuk pekerjaan MVP yang masih terbuka, lihat [Sisa jobdesk khusus MVP](docs/TODO-MVP.md); untuk pekerjaan online/kompetitif lihat [Sisa pekerjaan D1–D5](docs/TODO-SISA-D1-D5.md). Tandai item selesai hanya setelah kriteria dan pengujiannya terpenuhi.

P0 adalah fondasi gameplay, P1 adalah kompetisi online dasar, dan P2 adalah interaksi kompetitif. Pekerjaan dapat berjalan paralel memakai mock; integrasi dan penerimaan tetap mengikuti prioritas PRD. Daftar ini mengikuti usulan awal dalam kontrak, bukan menggantikan keputusan PRD atau menyatakan keputusan terbuka sudah final.

## Kegiatan bersama

- [ ] Baca PRD dan kontrak; catat pertanyaan dan persetujuan pada issue/PR kontrak awal.
- [ ] Buat issue per pekerjaan dengan pemilik, prioritas, kriteria penerimaan, kontrak yang dipakai, fixture, dan pengujian.
- [ ] Sepakati versi dependency, aturan format, struktur workspace, schema bersama, dan fixture sebelum menggabungkan implementasi.
- [ ] Gunakan branch dan PR terpisah; minta review pemilik domain serta konsumen yang terdampak.
- [ ] Jalankan pemeriksaan yang relevan, lengkapi dokumentasi, dan catat batas pengujian pada setiap PR.
- [ ] Ajukan perubahan interface melalui issue/PR kontrak; jangan mengubah makna, satuan, atau schema secara diam-diam.

---

## Developer 1 — Core Physics & Block Engine

**Fokus:** pergerakan dan interaksi fisik balok. Tidak memiliki logika skor, menu, atau backend.  
**Hasil utama:** `PhysicsManager.ts`, `Block.ts`, `CollisionManager.ts`, `RotationSystem.ts`, `DropSystem.ts`.

### P0 — Fondasi dan bentuk balok

- [ ] Siapkan integrasi Matter.js melalui Phaser dan adapter `PhysicsPort` sesuai kontrak.
- [ ] Tentukan konfigurasi board, foundation statis, gravitasi, dan satuan world bersama D2.
- [ ] Implementasikan tujuh bentuk `I`, `O`, `T`, `L`, `J`, `S`, dan `Z` dari definisi sel bersama.
- [ ] Buat collider yang sesuai dengan bentuk; samakan transformasi collider dan visual melalui anchor yang disepakati.
- [ ] Berikan identitas, bentuk, posisi, rotasi, fase, kecepatan, dan batas atas collider untuk setiap balok.
- [ ] Konfigurasikan massa, density, friction, restitution, dan inertia; catat nilai awal sebagai parameter tuning.

### P0 — Gerak, rotasi, drop, dan collision

- [ ] Implementasikan gerak horizontal balok aktif dan validasi batas board serta overlap.
- [ ] Implementasikan rotasi tepat 90° searah jarum jam sebelum drop; tolak rotasi yang melanggar batas atau overlap tanpa mengubah state.
- [ ] Implementasikan drop satu kali dan kunci gerak/rotasi sesudah dilepaskan.
- [ ] Deteksi collision antarbalok, foundation, batas, dan objek khusus yang relevan.
- [ ] Sediakan graf kontak, bounds, dan data kecepatan yang dibutuhkan D2 untuk stabilisasi dan tinggi.
- [ ] Tangani balok yang keluar area melalui API fisika dan laporkan ke gameplay; jangan mencatat skor di modul fisika.
- [ ] Jalankan simulasi fixed timestep tanpa double-step pada integrasi Phaser; sepakati batas catch-up bersama D2.
- [ ] Sediakan operasi reset dan hapus balok tanpa menghapus penopang yang masih dibutuhkan secara tidak sengaja.

### Pengujian dan integrasi

- [ ] Uji seluruh bentuk dan kesesuaian collider; uji empat rotasi kembali ke orientasi awal.
- [ ] Uji batas board, overlap, collision, drop ganda, balok keluar area, dan reset.
- [ ] Uji stabilisasi dan konsistensi simulasi dalam toleransi yang disepakati; dokumentasikan nilai dan perangkat uji.
- [ ] Sediakan fixture/contoh penggunaan `PhysicsPort` dan integrasikan dengan D2.
- [ ] Review perubahan fisika yang memengaruhi gameplay, rendering, atau aturan skor.

---

## Developer 2 — Gameplay Rules, Tower & Camera

**Fokus:** aturan permainan dan state tower dengan menggunakan interface fisika D1.  
**Hasil utama:** `Tower.ts`, `BlockGenerator.ts`, `ScoreSystem.ts`, `CameraManager.ts`, `ChunkManager.ts`, `GameRules.ts`.

### P0 — Alur gameplay dan generator

- [x] Bangun `GameplayPort` dan `FakePhysicsPort` agar aturan dapat diuji tanpa menunggu Matter.js.
- [x] Implementasikan state permainan, termasuk aiming, falling, settling, pause, dan rebuilding.
- [x] Batasi satu balok aktif; munculkan balok berikutnya hanya setelah kondisi settling terpenuhi.
- [x] Implementasikan generator ber-seed dan preview; gunakan seven-bag sebagai usulan awal.
- [x] Sepakati PRNG, encoding seed, algoritme shuffle, dan test vector bersama D4 sebelum sesi online diaktifkan. *(dipin di `shared/fixtures/block-generator.seed-sanmar-up.json`; menunggu ack D4)*
- [x] Teruskan perintah gerak, rotasi, dan drop ke `PhysicsPort`; tampilkan hasil gagal melalui interface untuk D3.

### P0 — Tower, tinggi, dan rebuild

- [x] Tentukan validitas struktur berdasarkan kontak dengan foundation, batas area, dan kondisi stabil yang disepakati bersama D1.
- [x] Hitung tinggi dari batas atas collider balok valid dan konversikan ke meter virtual sesuai ruleset.
- [x] Pisahkan current height, personal best lokal, dan personal best terverifikasi dari server.
- [x] Deteksi collapse dan tangani objek lepas; tetapkan perilaku timeout settling bersama D1.
- [x] Implementasikan rebuild tanpa menurunkan personal best; gunakan retensi struktur valid sebagai usulan awal sampai keputusan final.
- [x] Implementasikan kamera vertikal yang mengikuti tower dengan ruang penempatan balok.
- [x] Pastikan viewport culling tidak menghapus body atau penopang yang masih relevan.

### P1/P2 — Chunk dan efek

- [x] **P1:** Implementasikan chunk vertikal yang ukurannya dapat dikonfigurasi dan indeksnya mengikuti current height.
- [x] **P1:** Buat `TowerSnapshotInput` untuk active highest chunk, termasuk transisi naik, turun, dan rebuilding.
- [x] **P1:** Sediakan aturan koordinat relatif chunk dan fixture snapshot untuk D3/D4/D5.
- [x] **P2:** Sediakan penerapan effect yang diotorisasi server melalui interface bersama D5, termasuk durasi dan penanganan duplikasi.
- [x] **P2:** Pastikan challenge dan modifier tidak menghapus personal best atau mengubah skor terverifikasi.

### Pengujian dan integrasi

- [x] Uji generator dengan seed/test vector; uji tinggi, konektivitas, objek lepas, collapse, dan rebuild.
- [x] Uji current height turun sementara personal best tetap; uji batas chunk tepat serta transisi turun.
- [x] Uji kamera dan culling; sediakan fixture view untuk D3. *(adapter Matter D1 menunggu kode D1 masuk `main`)*
- [ ] Review kontrak snapshot, satuan, ruleset, dan efek bersama konsumen terkait. *(draft: `docs/HANDOFF-D2.md`)*

---

## Developer 3 — Frontend UI/UX & Mobile Experience

**Fokus:** pengalaman pengguna client, input, dan integrasi scene. Tidak mengubah aturan fisika atau logika backend.  
**Hasil utama:** `MenuScene.ts`, integrasi UI `GameScene.ts`, `ui/`, `InputController.ts`, `AudioManager.ts`, konfigurasi PWA.

### P0 — Gameplay dan kontrol

- [ ] Buat `FakeGameplayPort` agar scene dan HUD dapat dikerjakan sebelum integrasi D1/D2 selesai.
- [ ] Buat main menu, pause menu, dan antarmuka collapse/rebuild.
- [ ] Integrasikan `GameScene` dengan facade gameplay; render bentuk menggunakan definisi bersama.
- [ ] Tampilkan current height, personal best lokal/terverifikasi, preview balok, dan status permainan secara jelas.
- [ ] Implementasikan kontrol touch, gerak horizontal, rotasi, drop, serta alternatif keyboard/mouse.
- [ ] Cegah input ganda dan tampilkan feedback saat perintah ditolak atau sedang tidak tersedia.
- [ ] Tambahkan feedback visual/audio dan pengaturan audio yang sesuai.
- [ ] Terapkan layout responsif portrait, teks terbaca pada layar kecil, dan penanganan ukuran layar desktop.

### P1/P2 — Pengalaman online dan kompetitif

- [ ] **P1:** Buat UI registrasi/login, profil, leaderboard, rank pemain, dan status skor pending/verified/rejected.
- [ ] **P1:** Tampilkan preview highest active chunk dan status rebuilding tanpa mensimulasikan tower pemain lain.
- [ ] **P1:** Tangani loading, kosong, error, offline, reconnect, dan sesi aktif yang perlu diakhiri.
- [ ] **P2:** Buat UI pemilihan target, quiz, hasil jawaban, challenge, dan notifikasi.
- [ ] **P2:** Buat UI inventory, power-up, event, dan reward menggunakan kontrak D5.
- [ ] Gunakan `MockApiClient` dan `MockSocketClient` sampai layanan online tersedia; hindari logika aturan tersebar di UI.
- [ ] Siapkan manifest, ikon, dan service worker PWA sesuai strategi cache yang disepakati; uji perilaku update dan offline.

### Pengujian dan integrasi

- [ ] Uji touch, keyboard/mouse, input ganda, pause, rebuild, dan feedback kesalahan.
- [ ] Uji viewport mobile kecil, portrait, tablet, dan desktop; catat browser dan ukuran yang benar-benar diuji.
- [ ] Lampirkan screenshot/rekaman untuk perubahan visual utama.
- [ ] Ganti mock dengan adapter D2/D4/D5 dan uji state loading, gagal, pending, serta reconnect.

---

## Developer 4 — Backend Core & Leaderboard

**Fokus:** akun, sesi, skor, leaderboard, dan fondasi data. Tidak memiliki logika quiz atau efek challenge.  
**Hasil utama:** `auth/`, `players/`, `sessions/`, `scores/`, `leaderboard/`, database, kontrak `ApiClient`, dokumentasi API.

### Fondasi bersama dan P1 — Akun

- [ ] Usulkan skeleton monorepo, versi dependency, konfigurasi TypeScript, skrip standar, dan CI bersama pemilik domain lain.
- [ ] Siapkan Fastify, PostgreSQL, Redis, Prisma, Zod, lingkungan lokal, dan `.env.example` tanpa secret.
- [ ] Dokumentasikan instalasi, migrasi, seed uji, menjalankan layanan, dan pemeriksaan otomatis.
- [ ] Implementasikan registrasi, login, refresh/logout, hash password, autentikasi, dan profil pemain.
- [ ] Terapkan validasi request, otorisasi ownership, rate limit, error envelope, dan request ID.
- [ ] Dokumentasikan pengelolaan token/cookie, CORS/CSRF sesuai deployment, dan batas payload.

### P1 — Sesi, skor, leaderboard, dan snapshot

- [ ] Buat sesi server dengan seed dan ruleset yang dipin; sediakan pencarian sesi aktif dan penutupan sesi.
- [ ] Terima action log berurutan dengan deduplikasi, validasi owner, dan batas batch.
- [ ] Simpan setiap kandidat skor yang memenuhi aturan pencatatan dengan status pending, verified, atau rejected.
- [ ] Verifikasi kewajaran dasar dan aturan sesi; jangan memasukkan skor pending/rejected ke leaderboard.
- [ ] Pisahkan personal best terverifikasi dari current height dan simpan riwayat skor untuk rolling window.
- [ ] Implementasikan leaderboard global dan usulan rolling 24 jam, termasuk tie-break, fallback skor kedaluwarsa, rank sendiri, dan pagination.
- [ ] Simpan/layani snapshot active chunk dengan validasi owner, revisi klien, revisi server, dan batas payload.
- [ ] Implementasikan idempotensi dan transaksi aman untuk request bisnis yang berulang atau konkuren.
- [ ] Sediakan dokumentasi API/OpenAPI, schema/fixture bersama, dan kontrak `ApiClient` untuk D3/D5.
- [ ] Koordinasikan schema dan migrasi Prisma lintas domain bersama D5.

### Pengujian dan integrasi

- [ ] Uji autentikasi, otorisasi dua akun, validasi, sesi, dan error API.
- [ ] Uji idempotensi/konkurensi, revisi snapshot, serta transisi status skor.
- [ ] Uji batas rolling 24 jam, fallback skor, tie-break, dan pagination dengan waktu yang dikendalikan.
- [ ] Jalankan tes database/migrasi dan contract test terhadap fixture bersama; integrasikan client setelah adapter siap.
- [ ] Dokumentasikan keterbatasan verifikasi dasar dan keputusan anti-cheat sebelum leaderboard dipublikasikan.

---

## Developer 5 — Competitive Systems & Realtime

**Fokus:** quiz, challenge, power-up, event, reward, dan interaksi online. Menggunakan fondasi akun, sesi, dan leaderboard D4.  
**Hasil utama:** `quiz/`, `challenges/`, `powerups/`, `events/`, `rewards/`, `notifications/`, `SocketClient.ts`, kontrak realtime.

### Persiapan paralel

- [ ] Buat `FakeCoreServices`, fake clock, dan fake event transport yang mengikuti kontrak D4.
- [ ] Sepakati schema bersama D2/D3/D4 untuk effect, durasi, stacking, status, dan error sebelum integrasi.
- [ ] Usulkan model data domain kompetitif dan koordinasikan migrasi Prisma dengan D4.

### P2 — Quiz dan challenge

- [x] Siapkan bank soal general knowledge dengan empat pilihan dan satu jawaban benar.
- [x] Buat attempt dengan batas waktu; hindari pengulangan soal berlebihan sesuai aturan yang disepakati.
- [x] Validasi jawaban di server tanpa mengirim jawaban benar sebelum pemain menjawab.
- [x] Ikat token challenge pada pemain/target dan pastikan hanya dapat digunakan sekali.
- [ ] Implementasikan pemilihan target dari leaderboard serta penggunaan snapshot active chunk.
- [x] Validasi challenge, target, cooldown, shield, batas pemakaian, expiry, dan stacking secara transaksional. *(stacking masih terbuka dengan D2)*
- [x] Simpan challenge untuk target offline; sediakan inbox dan acknowledgement idempoten.
- [x] Koordinasikan penerapan efek sementara dengan D2 dan tampilannya dengan D3; jangan mengubah personal best atau skor verified. *(jembatan `client/src/game/effects.ts` + `D2Adapter.applyEffect()` sudah ada di klien; tampilan detail masih D3)*
- [x] Dokumentasikan batas jaminan pemulihan jika client crash sebelum acknowledgement.

### P2 — Power-up, event, reward, dan realtime

- [x] Implementasikan inventori, aktivasi power-up, durasi, cooldown, batas penggunaan, dan validasi transaksi.
- [x] Implementasikan konfigurasi event dari server. *(event dengan modifier gameplay belum ada: butuh ruleset/leaderboard terpisah dari D2 + D4)*
- [x] Implementasikan reward dan klaim idempoten tanpa keunggulan fisika permanen.
- [x] Implementasikan notifikasi dan `SocketClient` sesuai kontrak event serta otorisasi penerima. *(`client/src/online/SocketClient.ts` + method D5 di `ApiClient`)*
- [x] Implementasikan autentikasi koneksi, reconnect, deduplikasi event, dan pengambilan ulang data melalui HTTP. *(tiket sekali pakai, reconnect berjeda, dedupe `eventId`, hook `onReconnect` untuk refetch)*
- [x] Pastikan event realtime tidak membocorkan data privat dan tidak bergantung pada pengiriman exactly-once.

### Pengujian dan integrasi

- [x] Uji jawaban tidak bocor, expiry, token sekali pakai, serta cooldown/limit/shield.
- [ ] Uji transaksi inventori/reward, request konkuren, challenge offline, duplikasi, dan reconnect dengan fake clock.
- [ ] Uji izin event dan pemisahan ruleset event; integrasikan D2/D3/D4 melalui adapter.
- [ ] Jalankan alur dua akun: leaderboard → snapshot → quiz → challenge → inbox → efek → acknowledgement.

---

## Gerbang penerimaan bersama

- [ ] **P0:** D1 + D2 + D3 memainkan sesi lokal lengkap, termasuk tujuh bentuk, kontrol, tinggi, kamera, collapse, dan rebuild.
- [ ] **P1:** Client + D4 menjalankan akun, sesi, skor tervalidasi, leaderboard, dan snapshot; current height dapat turun tanpa menurunkan best.
- [ ] **P2:** Dua akun menjalankan quiz dan challenge asynchronous, termasuk penerima offline, retry, expiry, dan efek sementara.
- [ ] Hasil pengujian dan keputusan yang masih terbuka dicatat pada issue/PR; target performa dan dukungan perangkat ditetapkan dari hasil uji nyata.
