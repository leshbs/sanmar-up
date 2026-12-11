# Kesiapan lomba dan replay

Status: **belum siap untuk kompetisi berhadiah**. Versi engine pada sesi baru
menyatakan implementasi yang ditargetkan, bukan bukti bahwa klien memakainya.
Sesi lama memiliki versi engine `null`. Jangan memutihkan skor lama berdasarkan
status `verified` saja: status tersebut sebelumnya diberikan oleh pemeriksaan
dasar, bukan replay. Riwayat skor harus tetap tersedia.

## Pekerjaan sebelum lomba

1. Hubungkan gameplay ke sesi server: gunakan seed dan konfigurasi sesi,
   jalankan fixed tick, simpan dan kirim input pemain berurutan, termasuk tick.
   Tentukan perilaku kegagalan jaringan, retry, akhir sesi, dan pemulihan; jangan
   gunakan snapshot klien sebagai bukti skor.
2. Arsipkan implementasi engine dan ruleset berdasarkan versi, termasuk versi
   Matter dan konfigurasi. Replay harus membaca log lengkap dan efek yang
   diotorisasi server dalam urutan tick yang terdefinisi. Abaikan klaim hasil
   klien; hitung skor dan collapse dari simulasi server. Batasi waktu simulasi,
   jumlah input, frekuensi, tick, durasi, dan ukuran payload untuk mencegah
   penyalahgunaan. Input atau efek tidak valid harus gagal tertutup. Jika versi
   atau bukti tidak tersedia, skor tetap tidak terverifikasi.
3. Simpan bukti replay yang dapat diaudit, terikat ke sesi, versi, input dan
   efek, hasil, dan versi verifier. Buat leaderboard lomba tersendiri yang
   mensyaratkan bukti replay berhasil; jangan mengandalkan `verified` lama.
   Jangan hapus atau ubah riwayat skor lama untuk membuatnya memenuhi syarat.
4. Jalankan input identik pada server dan browser/perangkat sasaran, berulang
   dan dalam kondisi beban yang relevan. Catat selisih posisi dan sudut per tick
   serta urutan balok, collapse, dan skor. Sepakati kriteria penerimaan dengan
   penyelenggara berdasarkan hasil pengukuran; belum ada toleransi yang sah.
5. Gunakan PostgreSQL persisten dan uji backup serta pemulihan; migrasi harus
   dijalankan sebelum server baru. Perhatikan power-up, reward, tiket socket,
   dan transport realtime saat ini masih memakai penyimpanan memori dalam
   konfigurasi bawaan. Siapkan HTTPS di proxy tepercaya, secret acak melalui
   penyimpanan secret, rotasi, dan konfigurasi proxy yang membatasi sumber
   `X-Forwarded-For`. Rate limit bawaan proses tidak cukup untuk banyak instance;
   tambah pembatasan terpusat, pemantauan, alert, dan audit sebelum produksi.
6. Tetapkan dan publikasikan kelayakan, jendela lomba, hadiah, urutan tie-break,
   waktu pembekuan hasil, retensi bukti, serta prosedur pemeriksaan dan sengketa.
   Dua pemeriksa harus dapat mengulang verifier dan mencatat keputusan sebelum
   hadiah diberikan. Urutan leaderboard saat ini adalah tinggi menurun, waktu
   pencapaian menaik, lalu user ID; ini belum merupakan aturan lomba yang disetujui.

Jangan aktifkan hadiah sampai bukti replay, uji konsistensi dan kesiapan operasi
di atas lolos pemeriksaan dalam lingkungan lomba yang sesungguhnya.
