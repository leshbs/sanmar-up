# Recovery sesi kompetitif: status dan kebutuhan

Status: **belum tersedia**. Jangan gunakan snapshot tower sebagai checkpoint
physics atau menyatakan sesi bisa dilanjutkan setelah crash.

Yang sudah disimpan: seed, ID dan versi ruleset, konfigurasi sesi, action
berdasarkan sequence dan tick, serta rekam skor. Adapter memory dan PostgreSQL
menolak tick mundur pada action baru. Retry action dengan sequence dan payload
yang sama tidak menambah action kedua; payload yang berbeda menghasilkan 409.

Yang masih diperlukan sebelum recovery bisa dinyalakan:

1. D1/D2 perlu menyediakan ekspor dan impor physics yang terversi, termasuk
   vektor kecepatan linear, kecepatan sudut bertanda, posisi, sudut, fase,
   waktu stabilisasi dan state internal lain yang memengaruhi langkah berikutnya.
   `PhysicsBlock` saat ini hanya memberikan besar kecepatan dan tidak bisa
   digunakan untuk membangun kembali gerak. Perlu uji kelanjutan simulasi pada
   berbagai kontak dan versi engine, bukan hanya uji serialisasi.
2. Simpan versi engine, waktu simulasi, state generator, state gameplay dan
   skor, serta daftar efek dan ID yang telah diterapkan. Definisikan validasi,
   batas ukuran, otorisasi, urutan dan kompatibilitas format bersama D1/D2/D5.
3. Simpan checkpoint dan posisi log yang terkait secara atomik. Rancang
   deduplikasi aktivasi efek dan retry lintas proses dalam transaksi database;
   cache idempotensi saat ini tidak atomik dengan perubahan domain dan belum
   menjamin retry setelah crash atau pada beberapa proses.
4. Implementasikan proses pemulihan dan penutupan yang tidak dapat dipulihkan,
   termasuk status dan pesan untuk pemain. Kebijakan skor harus memastikan
   hasil sesi yang tidak dapat dipulihkan tidak diklaim terverifikasi; perubahan
   status atau pembatalan skor yang sudah terlanjur verified juga harus menjaga
   konsistensi leaderboard dan personal best.
5. Tambahkan migrasi dan kontrak shared/API/OpenAPI setelah format dan transisi
   status disepakati, lalu uji restart sungguhan, versi tidak cocok, rollback,
   dua akun, retry bersamaan, dan isolasi leaderboard pada PostgreSQL.

Verifikasi skor saat ini adalah pemeriksaan dasar, bukan replay dan bukan bukti
bahwa tinggi yang dikirim klien benar. Dokumen ini bukan persetujuan developer
lain dan bukan implementasi recovery.
