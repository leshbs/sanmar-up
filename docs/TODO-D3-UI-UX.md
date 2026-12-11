# To-do Developer 3 — UI/UX dan Mobile Experience

**Owner:** D3 (Lesharo)  
**Baseline:** checkout `main`, commit `758ea10`, diperiksa 11 Desember 2026. Ini rencana kerja, bukan status semua branch atau PR. Tandai tugas selesai hanya setelah bukti dan review tersedia.

**Acuan:** [jobdesk](../JOBDESK-DAN-TODO.md), [kontrak kerja dan integrasi](../KONTRAK-KERJA-DAN-INTEGRASI.md), [PRD](../SANMAR%20UP%20PRD.md), [handoff D4](HANDOFF-D4.md), [handoff D5](HANDOFF-D5.md), [OpenAPI](api/openapi.yaml), dan [template PR](../.github/pull_request_template.md). Kontrak masih rancangan untuk disepakati; keputusan PRD yang final tetap berlaku.

Rancangan visual dan daftar aset manual: [Panduan desain D3](PANDUAN-DESAIN-D3.md).

## Kondisi awal dan dependensi

- `client/src/index.ts` baru mengekspor `ApiClient`; `client/package.json` membangun library TypeScript, belum ada aplikasi browser, Vite, Phaser, scene, HUD, atau kontrol. `npm run dev` di root menjalankan server, bukan client.
- `@sanmar/shared` memiliki tipe core dan kompetitif serta fixture; `GameplayPort`, `PhysicsPort`, dan definisi sel bentuk pada kontrak belum diekspor dalam checkout ini. Itu adalah usulan kontrak, bukan API yang sudah siap dipakai. Koordinasikan D1/D2/D4 dan PR kontrak; sementara gunakan fake lokal yang mengikuti usulan, jangan membuat sumber geometri permanen yang berbeda.
- `HttpApiClient` tersedia untuk core, tetapi interface saat ini belum memiliki method quiz/challenge. Route dan fixture quiz/challenge ada di backend; perlu adapter dan kontrak yang dikoordinasikan dengan D4/D5. Power-up, event, reward, ticket realtime, dan WebSocket belum tersedia; gunakan mock dan tandai integrasi sebagai terblokir. Backend kompetitif saat ini in-memory; penyimpanan kompetitif Prisma belum ada.
- Status D1/D2 di branch atau PR lain belum diperiksa. Jangan menganggap integrasi gameplay siap berdasarkan dokumen ini.

## Daftar issue dan PR yang disarankan

Setiap butir berikut dapat menjadi satu issue/PR kecil. Owner D3; prioritas dan reviewer sesuai butir. Dependensi memblokir integrasi, bukan pekerjaan berbasis mock.

### D3-01 — Fondasi client browser dan mock gameplay (P0)

- [ ] Siapkan entry point browser, Vite dan dependensi client sesuai versi yang disepakati; pertahankan ekspor library `ApiClient` yang ada. Dokumentasikan perintah client dan server secara terpisah.
- [ ] Usulkan kontrak bersama `GameplayPort` dan sumber tunggal geometri ke D1/D2/D4; cantumkan unit, state, hasil penolakan, dan contoh. Buat fake lokal sesuai usulan selama PR kontrak belum tersedia.
- [ ] Siapkan komposisi adapter agar fake dan implementasi D2 dapat ditukar tanpa menulis ulang UI.
- **Selesai jika:** aplikasi browser bisa dijalankan dan dibangun; fake dapat menghasilkan state aiming, falling, settling, paused dan rebuilding; perbedaan dengan kontrak yang belum disepakati tercatat. Review D1/D2 untuk port, D4 untuk shared/build.

### D3-02 — Menu, HUD dan scene (P0)

- [ ] Buat main menu, pause/resume, dan layar collapse/rebuild; sambungkan `GameScene` ke facade, bukan ke body Matter.
- [ ] Render bentuk dan preview dari definisi bersama setelah tersedia; tampilkan tinggi saat ini, best lokal dan best terverifikasi secara terpisah, termasuk verified yang belum ada.
- [ ] Sambungkan viewport ke kamera D2; culling hanya menyembunyikan render, tidak menghapus penopang fisika. D2 tetap pemilik tick simulasi; pause menghentikan simulasi.
- **Selesai jika:** transisi dan HUD dapat didemokan dengan fake, termasuk tinggi turun tanpa menurunkan best dan pause yang benar. Bergantung pada D3-01; integrasi nyata direview D2.

### D3-03 — Input dan feedback mobile (P0)

- [ ] Buat kontrol sentuh untuk gerak horizontal, rotasi 90° dan drop, serta alternatif keyboard/mouse.
- [ ] Cegah input ganda dan nonaktifkan input yang tidak tersedia sesuai state; tampilkan feedback untuk perintah ditolak.
- [ ] Tambahkan feedback visual/audio dan pengaturan audio; buat layout portrait responsif, teks terbaca pada ponsel kecil, serta layout tablet dan desktop.
- **Selesai jika:** uji manual membuktikan kontrol, input ganda, pause, rebuild, dan penolakan bekerja; screenshot/rekaman mencantumkan browser, perangkat dan ukuran viewport. Bergantung pada D3-01/02; review D2 untuk perilaku gameplay.

### D3-04 — Integrasi sesi lokal (P0)

- [ ] Ganti fake dengan adapter D2 setelah port tersedia; gunakan API D1 melalui facade D2 dan bentuk bersama yang disepakati.
- [ ] Uji tujuh bentuk, gerak/rotasi/drop, stabilisasi, tinggi, kamera, pause, collapse/rebuild, dan best lokal yang tetap. Tangani kegagalan settling yang dilaporkan gameplay.
- **Selesai jika:** D1+D2+D3 dapat memainkan satu sesi lokal lengkap tanpa backend; hasil uji dan bagian yang belum diuji dicatat. Bergantung pada D1/D2 dan D3-01–03; review D1/D2.

### D3-05 — Akun dan sesi online (P1)

- [ ] Buat registrasi, login, logout, profil, pemulihan sesi aktif dan penanganan konflik sesi. Gunakan `HttpApiClient` atau mock yang mengimplementasikan `ApiClient`.
- [ ] Simpan access token di memori; refresh memakai cookie HttpOnly. Gunakan tipe/schema dari `@sanmar/shared`; tangani loading, kosong, offline, error, dan reconnect.
- [ ] Kirim `Idempotency-Key` untuk create session, actions, score, tower, dan finish; retry operasi yang sama memakai key dan body yang sama.
- **Selesai jika:** alur akun dan sesi diuji ke server memory, termasuk error dan retry; tidak ada DTO salinan atau token di localStorage. Review D4. Dapat dimulai dengan mock setelah D3-01.

### D3-06 — Skor, leaderboard dan tower pemain lain (P1)

- [ ] Tampilkan status skor pending/verified/rejected, ranking dan halaman leaderboard, serta bedakan `scoreHeightM` dari `currentHeightM`.
- [ ] Ambil snapshot ketika diperlukan dan render hanya active chunk, termasuk kosong/rebuilding dan transisi turun, tanpa physics pemain lain.
- [ ] Uji loading, kosong, error, pagination, reconnect, dan best yang tidak turun ketika current height turun.
- **Selesai jika:** alur P1 diuji bersama D2/D4: sesi → skor → verifikasi → leaderboard → snapshot; hanya verified ditampilkan sebagai skor leaderboard. Bergantung pada D3-05 dan snapshot D2 untuk integrasi penuh; review D2/D4.

### D3-07 — Quiz dan challenge (P2)

- [ ] Koordinasikan dengan D4/D5 perluasan kontrak `ApiClient` atau adapter kompetitif yang disepakati; gunakan DTO bersama dan fixture yang sudah ada. Jangan menyebarkan URL dan parsing error di komponen UI.
- [ ] Buat pemilihan target, quiz empat pilihan, hasil, konfirmasi challenge, inbox dan status. Jawaban divalidasi server; gunakan token hanya jika diberikan oleh server.
- [ ] Gunakan polling inbox selama WebSocket belum tersedia; uji expired, cooldown, limit, retry/idempotensi create dan ack, serta reconnect. Jangan mengklaim efek gameplay aktif sebelum integrasi D2 dan kebijakan pemulihan disepakati.
- **Selesai jika:** dua akun dapat menjalankan alur backend quiz → challenge → inbox dengan mode memory; state gagal/expired dapat dilihat. Efek dan penerimaan P2 penuh menunggu D2/D5. Review D2/D4/D5.

### D3-08 — Fitur kompetitif lanjutan dan realtime (P2)

- [ ] Buat tampilan inventory, power-up, event, reward dan notifikasi menggunakan mock yang mengikuti kontrak yang disepakati; tandai fitur belum tersedia kepada pemain bila belum terhubung.
- [ ] Setelah D5 menyediakan layanan dan `SocketClient`, integrasikan reconnect dan pengambilan ulang data; event adalah pemberitahuan, sumber kebenaran tetap HTTP.
- **Selesai jika:** UI diuji dengan mock; integrasi nyata dan gerbang P2 baru dicentang setelah backend, efek, retry, expiry, dan pemulihan diuji bersama D2/D4/D5. Saat ini integrasi nyata terblokir oleh layanan yang belum tersedia.

### D3-09 — PWA, kompatibilitas dan performa

- [ ] Sepakati strategi cache bersama tim; buat manifest, ikon dan service worker. Uji instalasi, update, offline dan pemulihan koneksi pada browser yang benar-benar tersedia.
- [ ] Ukur respons kontrol, rendering dan memori pada beberapa kelas perangkat; catat hasil untuk menetapkan target performa, aksesibilitas, dan matriks dukungan bersama tim.
- [ ] Pastikan permainan offline lokal tidak menjanjikan skor online terverifikasi atau sinkronisasi yang belum tersedia.
- **Selesai jika:** hasil dan batas uji perangkat/browser tercatat, dan strategi update/offline sesuai kesepakatan. Review pemilik build/client dan pihak terkait.

## Alur GitHub untuk setiap issue

1. [ ] Buat issue memakai [template feature](../.github/ISSUE_TEMPLATE/feature.md), atau [contract change](../.github/ISSUE_TEMPLATE/contract-change.md) untuk perubahan antarmuka. Isi owner D3, label domain dan prioritas, kriteria penerimaan, dependensi, fixture, dan bukti uji. Issue di atas adalah usulan; belum dibuat di GitHub.
2. [ ] Buat branch pendek dari `main` dan satu PR per perubahan yang terfokus; jangan merge langsung ke `main`. Gunakan [template PR](../.github/pull_request_template.md), tautkan issue, dan jelaskan perilaku, kontrak, risiko, pengujian serta screenshot/rekaman UI.
3. [ ] Minta minimal satu approval manusia selain penulis dan review pemilik domain terdampak. Perubahan kontrak memerlukan approval pemilik dan setidaknya satu konsumen terdampak; cantumkan kompatibilitas/migrasi bila breaking. Pengaturan branch protection dan CI perlu diverifikasi admin, tidak diasumsikan aktif.
4. [ ] Selesaikan konflik bersama pemilik file, pastikan pemeriksaan dan review lulus, lalu ikuti strategi merge tim. Catat batasan dan pengujian manual yang belum dilakukan; jangan mengklaimnya lulus.

## Pemeriksaan sebelum menyatakan pekerjaan selesai

- [ ] `npm install`
- [ ] `npm run typecheck`
- [ ] `npm run build`
- [ ] `npm test`
- [ ] `npm run lint` dan tes yang relevan dengan perubahan; lampirkan hasil CI bila tersedia.
- [ ] Jalankan `npm run dev` di terminal lain lalu `npm run smoke` untuk smoke backend; ini tidak menggantikan pengujian UI di browser.
- [ ] Catat hasil uji, versi browser/perangkat, ukuran viewport, screenshot/rekaman, dan kekurangan pada PR. Jangan commit `node_modules/`, `dist/`, `.env`, atau hasil build.
