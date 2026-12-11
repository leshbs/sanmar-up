# Pemeriksaan backend — 11 Desember 2026

Dasar: checkout `a673246`, pemeriksaan kode dan pengujian memory lokal. Ini
bukan persetujuan atau review dari D1/D2/D3/D5, dan tidak membuktikan status
database di lingkungan lain.

## Integrasi dan recovery

- Endpoint sesi, action, skor, snapshot dan leaderboard ada; client memiliki
  operasi retry dengan key dan payload tetap selama objeknya masih hidup.
  Gameplay D2 sekarang ada, tetapi `D2Adapter` membuat seed sendiri dan belum
  mengirim action, skor atau snapshot ke sesi online. Tes client online memakai
  HTTP/inject, bukan permainan D2 atau browser sungguhan.
- Active-session hanya memberi metadata dan sequence, bukan seed, konfigurasi,
  log atau state simulasi. Recovery permainan dan antrean retry setelah reload
  belum tersedia. Sepakati protokol dan urutan penulisan bersama D1/D2/D3;
  jangan mengirim skor simulasi lokal sebagai bukti online.
- Retry key yang sama diserialkan dalam satu proses untuk store yang sama.
  Tidak ada reservasi lintas proses atau transaksi atomik antara efek dan
  penyimpanan respons idempotensi. Crash setelah efek sebelum respons disimpan
  masih bisa menghasilkan duplikasi. Selesaikan bersama D4 sebelum multi-instance.
- Hanya skor `verified` masuk leaderboard, tetapi `verified` berarti lulus cek
  dasar, bukan validasi permainan. Batas pertumbuhan menggunakan seluruh
  `acceptedThroughSeq`, bahkan jika `lastActionSeq` yang diklaim lebih kecil;
  payload action dan waktu juga belum membuktikan simulasi. Klien dapat mengirim
  aksi dan tinggi palsu yang tampak masuk akal.

## Rilis dan skala

- Untuk hadiah kompetitif yang bernilai, rekomendasi: butuh bukti server-side
  yang lebih kuat, termasuk evaluasi replay deterministik bersama D1/D2. Format
  input, versi physics/ruleset, seed, clock dan vektor determinisme perlu
  disepakati; belum ada keputusan tim atau jaminan anti-cheat.
- Sebelum deployment: gunakan secret JWT acak kuat dan manajemen secret;
  aktifkan HTTPS dan secure cookie; batasi CORS ke origin yang dipercaya dan
  uji cookie SameSite=Lax serta perlindungan CSRF sesuai topologi deployment.
  `trustProxy: true` mempercayai forwarded headers: hanya gunakan di belakang
  proxy tepercaya yang menimpa header tersebut; bila server dapat diakses
  langsung, IP untuk rate limit bisa dipalsukan. Atur batas proxy yang tepat.
- Rate limit saat ini per proses, bukan global; Redis belum aktif. Tiket socket,
  transport event, power-up dan reward juga tersimpan di memori; reward dan
  power-up hilang saat restart bahkan dengan `STORE=prisma`. WebSocket event
  at-most-once dan klien perlu refetch. Monitor error, latensi, rate limit,
  koneksi dan ukuran leaderboard tanpa mencatat token; uji beban sesuai target
  pemain, konkurensi, dan deployment sebelum menetapkan kapasitas.
- Leaderboard membaca dan mengurutkan kandidat di aplikasi serta membaca
  snapshot per hasil. Ukur terlebih dahulu; pertimbangkan query terindeks,
  cache dengan invalidasi dan jendela 24 jam yang benar, serta Redis untuk
  rate limit/tiket/event lintas instance bila kebutuhan membenarkannya. Belum
  ada angka kapasitas atau Redis runtime yang tervalidasi.

## Menunggu koordinasi / database

- PostgreSQL migration, seed, `test:integration`, rollback dan verifikasi
  lingkungan lain sengaja belum dijalankan. Siapkan database uji terisolasi,
  backup dan rencana restore; uji migrasi dan rollback pada salinan terpisah.
  Migration SQL tidak otomatis membuktikan rollback atau kesiapan produksi.
- Event gameplay harus punya ruleset dan leaderboard terisolasi; desain ID,
  versi, validasi skor dan migrasi perlu disepakati D2/D4/D5. Notifikasi
  leaderboard/tower belum diimplementasikan; tentukan penerima, otorisasi,
  payload dan recovery/refetch sebelum implementasi dan uji isolasi dua akun.
- Perubahan shared/API, OpenAPI, serta migrasi lintas domain memerlukan review
  pemilik terdampak. Tidak ada kesepakatan atau komunikasi eksternal yang
  diasumsikan dari pemeriksaan ini.
