# Rencana integrasi dan pengukuran rilis

Status: rencana kerja berdasarkan keputusan produk yang disetujui pengguna, bukan
bukti review pemilik, implementasi, pengujian perangkat, atau kesiapan rilis.
[Keputusan produk](KEPUTUSAN-PRODUK.md) adalah target; API v1, schema dan kode
yang ada menjelaskan perilaku saat ini. Catat hasil dan reviewer aktual pada PR.

## Kontrak saat ini dan perubahan yang dibutuhkan

| Area | Tersedia sekarang | Target dan pekerjaan sebelum diterapkan |
| --- | --- | --- |
| Sesi | Create mengembalikan seed, ruleset dan konfigurasi; active-session hanya metadata dan sequence. Gameplay memakai seed lokal. | D1/D2/D3/D4 merancang engine version dan cara gameplay memakai seed server. Tentukan versi lama, kompatibilitas serta migrasi sebelum mengubah DTO. |
| Input/replay | Action menerima seq, tick, kind dan payload; bukan bukti simulasi. | D1/D2/D4 menentukan format input tervalidasi, urutan pada tick sama, PRNG dan vektor uji; implementasi replay server belum ada. |
| Recovery | Snapshot tower menampilkan active chunk, bukan state simulasi. Retry client mempertahankan key selama objek operasi hidup. | D1/D2/D3/D4 mendesain checkpoint lengkap, antrean persisten, urutan commit/ack, kompatibilitas dan penghentian aman. Uji crash sebelum dan sesudah commit. |
| Skor | `verified` berarti lolos pemeriksaan dasar, bukan replay; leaderboard memuat skor tersebut. | D2/D4 merancang pemisahan skor lama dan skor kompetitif yang wajib pending sampai replay lolos, termasuk migrasi leaderboard. Jangan pakai status sekarang sebagai bukti untuk kompetisi berhadiah. |
| Efek/reward/event | Sebagian efek dan API ada; precision drop, recovery efek, pemberian stok oleh claim dan event gameplay belum tersedia. | D1/D2/D4/D5 merancang durasi, ID/ack, expiry, stok dan isolasi leaderboard; D3 meninjau UI. Tidak mengiklankan target sebagai endpoint yang berjalan. |
| Realtime | Tiket dan transport berjalan per proses; socket bisa kehilangan event. | D3/D4/D5 menentukan otorisasi leaderboard/tower dan refetch setelah reconnect, serta arsitektur lintas proses sebelum deployment multi-instance. |

`@sanmar/shared` adalah sumber tipe/schema implementasi; OpenAPI dan fixture
harus mencerminkan perilaku server yang benar-benar tersedia. Proposal kontrak
baru disimpan sebagai rancangan terpisah sampai implementasi dan review selesai.
Jangan menambah field wajib atau mengubah arti status tanpa rencana versi,
kompatibilitas, migrasi data, rollback dan pengujian konsumen.

## Review perubahan

| Perubahan | Pemilik/koordinator | Reviewer dan konsumen yang harus dilibatkan |
| --- | --- | --- |
| Physics, input, tick, ruleset | D1/D2; D4 koordinasi shared | D3/D4, serta D5 bila efek terdampak |
| API sesi, checkpoint, skor, leaderboard, migrasi inti | D4 | D1/D2/D3, D5 bila kompetitif terdampak |
| Efek, inventori, reward, event dan realtime | D5; D4 untuk shared/API dan migrasi | D1/D2 untuk physics/gameplay, D3 untuk client, D4 untuk backend |
| UI, aksesibilitas dan perangkat | D3 | D1/D2 untuk kontrol dan physics; D4/D5 bila alur online terdampak |

Gunakan template [perubahan kontrak](../.github/ISSUE_TEMPLATE/contract-change.md)
dan [PR](../.github/pull_request_template.md). Cantumkan perilaku sebelum/sesudah,
payload dan error, versi, konsumen, rencana rollout/rollback, migrasi baru,
fixtures, pengujian, dan reviewer aktual. Jangan mengubah migrasi yang sudah
dibagikan. Review oleh orang yang disebut belum dilakukan hanya karena tercantum
di tabel. Perubahan breaking membutuhkan strategi bagi client lama sebelum rilis.

## Rencana pengukuran perangkat dan jaringan

Belum ada daftar perangkat pemain, hasil pengukuran, atau target numerik rilis
yang disetujui. D3 mengumpulkan perangkat/browser/OS dan metode input dari
calon pemain; D1/D2/D4 membantu memilih minimal satu ponsel kelas bawah, satu
ponsel umum, dan desktop dari populasi tersebut. Uji browser dan versi aktual
yang dipilih, orientasi, ukuran layar, refresh rate, kondisi baterai dan suhu;
jangan menyimpulkan dukungan browser dari tes Node atau emulator saja.

Untuk setiap kombinasi, catat build/commit, konfigurasi, perangkat, browser,
durasi, jumlah pengulangan dan hasil mentah. Jalankan skenario awal permainan,
menara tinggi, collapse, pause/resume, perpindahan tab dan sesi panjang.
Ukur distribusi waktu frame (median, p95/p99 dan frame terlambat), serta latensi
input-ke-feedback dan input-ke-perubahan game dengan metode yang dicatat.
Laporkan juga freeze, error, dan keterbatasan metode; jangan menyebut 60 tick
sebagai bukti 60 FPS atau respons input yang baik.

Uji koneksi normal, latensi dan jitter, kehilangan paket, offline saat request,
putus setelah server commit tetapi sebelum respons, reconnect dan reload/crash.
Catat profil jaringan dan gunakan data uji; verifikasi urutan, retry dengan key
dan payload yang sama, hasil duplikat, pesan ke pemain dan refetch setelah
reconnect. Uji dua akun untuk isolasi data. Recovery gameplay saat ini belum
tersedia: catat kegagalannya sebagai gap, bukan tes recovery lulus. Jalankan juga
pengujian pada perangkat dan jaringan nyata sebelum menyetujui target.

## Aksesibilitas, kapasitas dan keamanan

- D3 menguji keyboard dan sentuh, fokus terlihat, nama kontrol untuk pembaca
  layar, keterbacaan/kontras, zoom dan feedback yang tidak hanya memakai warna
  atau suara. Catat teknologi bantu, langkah, hasil dan masalah; pilih standar
  dan ambang rilis bersama tim berdasarkan kebutuhan pemain dan hasil uji.
- D4/D5 menetapkan skenario dan mengukur concurrent users, request rate,
  latensi p95/p99, error, CPU/memori dan batas database/socket pada deployment
  representatif. Catat konfigurasi, dataset dan durasi; memory store dan hasil
  satu proses tidak membuktikan kapasitas produksi atau multi-instance.
- D4/D5 menguji auth dan otorisasi dua akun, session/token, TLS, cookie/CORS/
  CSRF sesuai topologi, secrets, proxy terpercaya, rate limiting, idempotensi,
  validasi payload, reconnect dan recovery. Uji backup/restore serta migrasi
  hanya pada database terisolasi. Catat temuan, tingkat keparahan dan perbaikan;
  jangan mencatat token atau data pribadi dalam bukti pengujian.

Pemilik dan konsumen meninjau hasil, memilih browser/perangkat dan menetapkan
target terukur beserta batas risiko dan bukti pada PR/keputusan rilis. Semua
item tanpa hasil atau review tetap terbuka.
