# D3-08/09 — Mock kompetitif dan usulan PWA

## Status

D5 menyediakan tipe kompetitif di `@sanmar/shared`, tetapi checkout ini belum memiliki layanan power-up, inventory, event, reward, tiket realtime atau `SocketClient`/server WebSocket. Mock `MockCompetitiveSource` menggunakan DTO bersama, berisi data contoh lokal, dan tidak mengaktifkan efek, mengklaim reward, atau menerima notifikasi akun. Layar memberi label contoh dan menonaktifkan aksi yang belum tersedia. Nama/route dan kontrak akses layanan masih perlu review D2/D4/D5; ini bukan API baru yang disepakati. Integrasi socket, reconnect, pengambilan ulang data HTTP, deduplikasi event, retry dan expiry nyata masih menunggu D5; event tidak boleh menjadi sumber kebenaran. Gerbang P2 belum lulus.

## Strategi cache sementara untuk review pemilik client/build

- Manifest, ikon dummy, dan service worker tersedia pada build produksi yang di-host di root origin (`/`). Service worker tidak diregistrasi pada Vite dev server; gunakan `npm run build` lalu `npm run preview -w @sanmar/client` untuk pengujian. HTTPS diperlukan pada deployment, dengan pengecualian localhost pada browser yang mendukungnya.
- Instalasi worker menyimpan `index.html`, manifest, ikon, dan aset build versioned; jika salah satu gagal, worker baru tidak terpasang. Nama cache berasal dari hash isi build. Navigasi root mencoba jaringan dahulu lalu shell tersimpan saat offline; aset shell menggunakan cache. Worker tidak mencegat atau menyimpan request `/api`, request lintas origin, maupun data akun, sesi, skor, leaderboard, atau snapshot.
- Worker baru menunggu; pengguna memilih **Perbarui sekarang**, setelah diberi tahu bahwa reload mengakhiri permainan. Worker lama tidak dihapus sebelum aktivasi worker baru. Service worker lama versi lain dengan prefix `sanmar-shell-` dibersihkan saat aktivasi. Belum ada strategi migrasi atau jaminan pembaruan seluruh tab lama.
- Offline hanya mungkin setelah aplikasi berhasil dimuat dan shell dipasang. Best lokal mengikuti penyimpanan browser dan bisa hilang jika penyimpanan dibersihkan; tidak ada antrean, sinkronisasi, atau skor online terverifikasi. Keberadaan cache dan informasi konektivitas browser bukan jaminan server dapat dijangkau.
- Kebijakan ini adalah **usulan**, belum disepakati tim. Review perlu mencakup scope deployment, pembaruan multi-tab, rollback, kuota/eviction, versi data, sesi aktif dan pemulihan.

## Pengujian dan batasan

`npm run test:competitive-pwa -w @sanmar/client` menguji render mock (termasuk kosong dan escaping), cache shell, fallback offline simulasi, isolasi API, pembersihan cache, dan aktivasi update eksplisit melalui simulasi worker Node. Ini bukan uji installability, lifecycle, UI, waktu rendering, memori atau jaringan pada browser/perangkat. Jenis perangkat, versi browser, viewport dan screenshot tidak tersedia; jangan mengklaim kompatibilitas atau performa tertentu. Pada sesi sebelumnya akses browser in-app tidak tersedia dan izin Computer Use Chrome ditolak; tidak ada pengukuran perangkat yang dapat dilaporkan.

Untuk penerimaan manual setelah akses tersedia: build + preview di HTTPS/localhost; buka sekali online dan tunggu instalasi worker; uji tutup/buka offline dan pemulihan online; uji install prompt dan hapus/instal ulang; siapkan build baru dan pastikan update menunggu konfirmasi, termasuk dua tab dan sesi aktif; cek tidak ada respons API atau credential di Cache Storage; uji layar mock loading/kosong/error dan tombol disabled. Rekam versi browser/OS, perangkat fisik atau emulator, viewport, hasil serta screenshot.

Pada beberapa kelas perangkat (ponsel kecil, ponsel menengah, tablet/desktop), ukur latensi sentuh-ke-respons beberapa kali, frame time/jank ketika tower dan kontrol aktif, waktu muat awal/ulang/offline, penggunaan dan pertumbuhan memori selama sesi panjang, serta ukuran cache. Catat metode, durasi, jumlah sampel dan kondisi daya/jaringan sebelum mengusulkan target performa, aksesibilitas dan matriks browser. Tidak ada angka target atau hasil yang diasumsikan pada tahap ini.
