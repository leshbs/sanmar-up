# Catatan review fisika Matter

Status ini adalah review kode dan tes lokal; belum merupakan persetujuan D1/D2/D3/D4/D5.

## P0 — integrasi dan visual

- `D2Adapter` menjadwalkan satu `requestAnimationFrame`, `GameplayEngine.tick` mengakumulasi waktu dan memanggil `PhysicsPort.step` pada fixed tick. `MatterPhysicsPort` memiliki engine mandiri tanpa runner; konfigurasi Phaser di `main.ts` tidak mengaktifkan physics. Tes client memeriksa jumlah langkah dan pause. Ini bukan pengukuran pada semua perangkat.
- Collider tersusun dari empat sel `SHAPE_CELLS`; anchor yang dipublikasikan dikoreksi dari pusat massa Matter ke pusat bounding box awal. `GameScene` menggambar sprite dengan pusat dan rotasi tersebut, ukuran berdasarkan sel. Foundation visual dan fisik sama-sama dimulai pada `foundationTopY`; batas horizontal memakai board rules. Tepi visual tidak membentuk dinding fisik.
- Review bentuk PNG secara statis menunjukkan tujuh siluet mengikuti sel bersama. Ini belum menggantikan inspeksi overlay collider, rotasi, kontak dan tepi board dalam sesi interaktif pada perangkat nyata bersama D1/D2/D3.

## P1/P2 — keputusan terbuka untuk tim

- Generator memiliki seed dan vektor tes sendiri; adapter lokal saat ini membuat seed acak dan server menghasilkan seed sesi terpisah. Belum ada jalur replay fisika end-to-end atau verifikasi replay server. Tes yang mengulang fixed-step pada satu runtime tidak menjamin hasil sama lintas browser, arsitektur, atau versi Matter.
- D2/D4 perlu menyepakati versi ruleset dan engine, sumber seed sesi, urutan input per tick, format replay, toleransi numerik dan test vector lintas perangkat sebelum menjanjikan determinisme atau memakainya sebagai bukti skor.
- Adapter menyediakan pengali gravitasi dan impulse. `setStabilityMultiplier` tidak diimplementasikan sehingga efek stability/stabilizer/anchor dilaporkan unsupported; magnet juga belum memiliki operasi. D2/D5 perlu menyepakati semantik dan kalibrasi sebelum fitur tersebut dianggap selesai. Parameter gravitasi, friksi dan ambang stabilitas saat ini merupakan nilai awal, bukan hasil kalibrasi tim.
