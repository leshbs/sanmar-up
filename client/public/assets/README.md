# Aset client

Gambar disediakan oleh pengguna: wordmark, tujuh tetromino, latar/tepi/foundation arena, dan ikon UI. Aset PNG dikecilkan untuk penggunaan web; wordmark dipotong ke batas transparansinya. Referensi lembar lengkap tetap berada pada berkas sumber yang diberikan pengguna.

`blocks/` digunakan pada scene dan preview. Ukuran sprite diturunkan dari `SHAPE_CELLS` dan `cellSizeWorldPx`; sprite berotasi pada pusat bounding box, tanpa mengubah fisika. Bentuk dan kesesuaian collider masih perlu diperiksa dengan implementasi fisika D1 dan pada perangkat nyata.

`arena/` adalah lapisan visual: foundation dimulai pada `foundationTopY`, sedangkan tepi board tidak membuat collider baru. `ui/` memuat empat state setiap ikon; kontrol dan pause memakai state yang tersedia. Ikon lainnya disiapkan untuk layar yang relevan. `brand/` adalah wordmark game untuk menu.
