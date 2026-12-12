# Bank soal SMP — Pascal, Logika, Sains, KTI, dan Video

Dokumen untuk peninjauan materi; belum diintegrasikan ke bank soal aplikasi. Semua soal berbentuk pilihan ganda dengan empat opsi dan satu jawaban benar. Trivia juga menggunakan pilihan ganda. Tingkat kesulitan maksimum sedang.

| Materi | Jumlah | Mudah | Sedang |
| --- | ---: | ---: | ---: |
| Pascal dasar | 20 | 10 | 10 |
| Penalaran logika | 20 | 10 | 10 |
| Critical Science Investigation (Matematika + IPA) | 20 | 10 | 10 |
| Penelitian dan KTI ringkas | 12 | 6 | 6 |
| Pembuatan video | 8 | 4 | 4 |
| **Total** | **80** | **40** | **40** |

Data dalam soal investigasi adalah contoh rekaan. Label tingkat adalah perkiraan awal dan perlu diuji pada siswa. Kunci dan pembahasan dalam dokumen ini ditujukan untuk penyusun, bukan ditampilkan sebelum siswa menjawab. Referensi di akhir setiap kategori mendukung konsep, bukan sumber soal salinan.


---

## Bahasa Pascal dasar

Semua soal menggunakan bahasa pemrograman Free Pascal. Potongan kode dianggap berada di dalam program yang benar; variabel yang digunakan telah dideklarasikan dengan tipe yang sesuai. Setiap soal memiliki satu jawaban benar.

### Mudah

#### 1. Mengenal Pascal
**Topik:** Sejarah Pascal  
**Jenis:** Trivia  
**Tingkat:** Mudah

Siapa perancang bahasa pemrograman Pascal?

A. Niklaus Wirth  
B. Thomas Edison  
C. Alan Turing  
D. Isaac Newton  

**Kunci:** A  
**Pembahasan:** Pascal dirancang oleh Niklaus Wirth.

#### 2. Kegunaan Pascal
**Topik:** Bahasa pemrograman  
**Jenis:** Trivia  
**Tingkat:** Mudah

Pascal dalam konteks soal ini adalah apa?

A. Nama sistem operasi  
B. Perangkat untuk mencetak kertas  
C. Bahasa pemrograman  
D. Jenis monitor  

**Kunci:** C  
**Pembahasan:** Pascal adalah bahasa yang digunakan untuk menulis program komputer.

#### 3. Menampilkan teks
**Topik:** Keluaran  
**Jenis:** Konsep  
**Tingkat:** Mudah

Perintah mana yang menampilkan teks `Halo` lalu berpindah baris?

A. `writeln('Halo');`  
B. `readln('Halo');`  
C. `writeln(Halo);`  
D. `var('Halo');`  

**Kunci:** A  
**Pembahasan:** `writeln` menampilkan teks dalam tanda petik lalu mengakhiri baris.

#### 4. Membaca masukan
**Topik:** Masukan  
**Jenis:** Konsep  
**Tingkat:** Mudah

Variabel `umur` bertipe `integer`. Perintah mana yang membaca bilangan dari masukan ke variabel tersebut?

A. `write('umur');`  
B. `writeln(umur);`  
C. `readln(umur);`  
D. `umur := 'umur';`  

**Kunci:** C  
**Pembahasan:** `readln(umur)` membaca nilai masukan dan menyimpannya di `umur`.

#### 5. Tipe bilangan bulat
**Topik:** Tipe data  
**Jenis:** Konsep  
**Tingkat:** Mudah

Tipe mana yang cocok untuk menyimpan jumlah buku berupa bilangan bulat?

A. `string`  
B. `boolean`  
C. `integer`  
D. `char`  

**Kunci:** C  
**Pembahasan:** `integer` menyimpan bilangan bulat, misalnya 12.

#### 6. Pemberian nilai
**Topik:** Variabel dan penugasan  
**Jenis:** Konsep  
**Tingkat:** Mudah

Simbol apa yang digunakan untuk memberikan nilai kepada variabel dalam Pascal?

A. `<>`  
B. `:=`  
C. `>=`  
D. `==`  

**Kunci:** B  
**Pembahasan:** Misalnya, `skor := 10;` memberikan nilai 10 kepada `skor`.

#### 7. Hasil penjumlahan
**Topik:** Aritmetika  
**Jenis:** Penalaran kode  
**Tingkat:** Mudah

Apa yang ditampilkan oleh `writeln(4 + 3);`?

A. 43  
B. 1  
C. 7  
D. 12  

**Kunci:** C  
**Pembahasan:** Penjumlahan 4 dan 3 menghasilkan 7.

#### 8. Nilai Boolean
**Topik:** Tipe data  
**Jenis:** Konsep  
**Tingkat:** Mudah

Pasangan nilai mana yang termasuk nilai `boolean`?

A. `true` dan `false`  
B. `'A'` dan `'B'`  
C. `3.5` dan `4.5`  
D. `1` dan `2`  

**Kunci:** A  
**Pembahasan:** `boolean` menyatakan nilai logika `true` atau `false`.

#### 9. Blok perintah
**Topik:** Struktur program  
**Jenis:** Konsep  
**Tingkat:** Mudah

Pasangan kata kunci mana yang membatasi sekumpulan perintah dalam satu blok Pascal?

A. `integer` dan `real`  
B. `read` dan `write`  
C. `true` dan `false`  
D. `begin` dan `end`  

**Kunci:** D  
**Pembahasan:** Perintah di dalam blok ditulis di antara `begin` dan `end`.

#### 10. Percabangan
**Topik:** Percabangan  
**Jenis:** Konsep  
**Tingkat:** Mudah

Kata kunci mana yang digunakan untuk memeriksa suatu kondisi dalam percabangan?

A. `var`  
B. `program`  
C. `if`  
D. `writeln`  

**Kunci:** C  
**Pembahasan:** `if` memeriksa kondisi dan menjalankan perintah yang sesuai ketika kondisi benar.

### Sedang

#### 11. Urutan operasi
**Topik:** Aritmetika  
**Jenis:** Penalaran kode  
**Tingkat:** Sedang

Apa yang ditampilkan oleh `writeln(2 + 3 * 4);`?

A. 24  
B. 14  
C. 20  
D. 11  

**Kunci:** B  
**Pembahasan:** Perkalian dikerjakan lebih dahulu: 2 + 12 = 14.

#### 12. Tanda kurung
**Topik:** Aritmetika  
**Jenis:** Penalaran kode  
**Tingkat:** Sedang

Apa yang ditampilkan oleh `writeln((2 + 3) * 4);`?

A. 20  
B. 24  
C. 9  
D. 14  

**Kunci:** A  
**Pembahasan:** Bagian dalam kurung dihitung dahulu: 5 × 4 = 20.

#### 13. Pembagian bulat
**Topik:** Operator `div`  
**Jenis:** Penalaran kode  
**Tingkat:** Sedang

Apa hasil dari ekspresi `17 div 5`?

A. 2  
B. 3  
C. 3,4  
D. 4  

**Kunci:** B  
**Pembahasan:** `div` menghasilkan bagian bulat dari pembagian bilangan bulat; 17 dibagi 5 menghasilkan 3 dengan sisa 2.

#### 14. Sisa pembagian
**Topik:** Operator `mod`  
**Jenis:** Penalaran kode  
**Tingkat:** Sedang

Apa hasil dari ekspresi `17 mod 5`?

A. 3  
B. 5  
C. 2  
D. 12  

**Kunci:** C  
**Pembahasan:** `mod` menghasilkan sisa pembagian; 17 = 3 × 5 + 2.

#### 15. Memperbarui variabel
**Topik:** Penugasan  
**Jenis:** Penalaran kode  
**Tingkat:** Sedang

Jika `skor` bertipe `integer`, apa yang ditampilkan kode berikut?

```pascal
skor := 6;
skor := skor + 4;
writeln(skor);
```

A. 64  
B. 6  
C. 4  
D. 10  

**Kunci:** D  
**Pembahasan:** Nilai awal 6 ditambah 4, lalu hasilnya disimpan kembali sebagai 10.

#### 16. Memilih cabang
**Topik:** Percabangan `if`  
**Jenis:** Penalaran kode  
**Tingkat:** Sedang

Jika `nilai` bertipe `integer`, teks apa yang ditampilkan?

```pascal
nilai := 70;
if nilai >= 75 then
  writeln('Lulus')
else
  writeln('Belajar lagi');
```

A. `Lulus`  
B. `Lulus Belajar lagi`  
C. `Belajar lagi`  
D. `75`  

**Kunci:** C  
**Pembahasan:** 70 tidak lebih besar atau sama dengan 75, sehingga bagian `else` dijalankan.

#### 17. Perulangan
**Topik:** Perulangan `for`  
**Jenis:** Penalaran kode  
**Tingkat:** Sedang

Jika `i` bertipe `integer`, berapa kali teks `Hai` ditampilkan oleh kode berikut?

```pascal
for i := 1 to 3 do
  writeln('Hai');
```

A. 4 kali  
B. 1 kali  
C. 2 kali  
D. 3 kali  

**Kunci:** D  
**Pembahasan:** Perulangan berjalan untuk `i` bernilai 1, 2, dan 3.

#### 18. Membandingkan nilai
**Topik:** Operator perbandingan  
**Jenis:** Penalaran kode  
**Tingkat:** Sedang

Manakah ekspresi yang bernilai `true`?

A. `4 > 7`  
B. `4 = 7`  
C. `4 >= 7`  
D. `4 <> 7`  

**Kunci:** D  
**Pembahasan:** `<>` berarti tidak sama dengan, dan 4 memang tidak sama dengan 7.

#### 19. Logika dua syarat
**Topik:** Operator Boolean  
**Jenis:** Penalaran kode  
**Tingkat:** Sedang

Apa nilai dari `(5 > 3) and (2 > 4)`?

A. `true`  
B. `false`  
C. `5`  
D. `2`  

**Kunci:** B  
**Pembahasan:** Syarat pertama benar, tetapi syarat kedua salah. `and` bernilai benar jika kedua syarat benar.

#### 20. Menentukan bilangan genap
**Topik:** Operator `mod` dan percabangan  
**Jenis:** Penerapan  
**Tingkat:** Sedang

Variabel `n` bertipe `integer` dan berisi bilangan positif. Kondisi mana yang benar tepat ketika `n` genap?

A. `n mod 2 = 1`  
B. `n div 2 = 1`  
C. `n mod 2 = 0`  
D. `n > 2`  

**Kunci:** C  
**Pembahasan:** Bilangan genap memiliki sisa 0 ketika dibagi 2.

### Sumber

- [Free Pascal: Quick Start](https://www.freepascal.org/_new/docs/quick-start/) — struktur dasar, variabel, masukan/keluaran, percabangan, dan perulangan.
- [Free Pascal: Expressions](https://docs.freepascal.org/docs-html/current/ref/refch12.html) — prioritas operator dan tanda kurung.
- [Free Pascal: Arithmetic operators](https://www.freepascal.org/docs-html/3.2.0/ref/refsu44.html) — pembagian bulat dan sisa pembagian.
- [Free Pascal Wiki: Basic Pascal Tutorial](https://wiki.freepascal.org/Basic_Pascal_Tutorial/Print_version) — konsep dasar bahasa dan masukan/keluaran.
- [Niklaus Wirth: The Programming Language Pascal](https://www.standardpascal.org/The_Programming_Language_Pascal_1970.pdf) — sumber asli tentang bahasa Pascal dan perancangnya.

---

## Penalaran logika

Untuk siswa SMP. Semua soal orisinal berbentuk pilihan ganda dengan satu jawaban benar. Pada soal pola, ikuti aturan yang disebutkan dalam soal. Trivia memakai fakta yang dirujuk pada sumber di akhir.

### Mudah

#### 1. Barisan bertambah
**Topik:** Pola bilangan | **Jenis:** Pilihan ganda | **Tingkat:** Mudah

Suatu barisan dimulai dengan 4 dan setiap suku berikutnya diperoleh dengan menambah 3. Berapakah suku setelah 4, 7, 10, 13?

A. 15  
B. 16  
C. 14  
D. 17  

**Kunci:** B  
**Pembahasan:** 13 + 3 = 16.

#### 2. Pola warna
**Topik:** Pola berulang | **Jenis:** Pilihan ganda | **Tingkat:** Mudah

Manik-manik disusun dengan urutan warna merah, biru, kuning yang berulang terus. Jika manik pertama merah, apa warna manik kedelapan?

A. Hijau  
B. Merah  
C. Kuning  
D. Biru  

**Kunci:** D  
**Pembahasan:** Setiap tiga manik polanya berulang; manik ke-8 sewarna dengan manik ke-2, yaitu biru.

#### 3. Mengurutkan tinggi
**Topik:** Perbandingan | **Jenis:** Pilihan ganda | **Tingkat:** Mudah

Rani lebih tinggi daripada Bima. Bima lebih tinggi daripada Sinta. Siapa yang paling pendek di antara mereka?

A. Bima  
B. Tidak dapat ditentukan  
C. Rani  
D. Sinta  

**Kunci:** D  
**Pembahasan:** Urutan dari tertinggi adalah Rani, Bima, Sinta.

#### 4. Keanggotaan kelompok
**Topik:** Deduksi | **Jenis:** Pilihan ganda | **Tingkat:** Mudah

Semua anggota klub robotik memakai kartu biru. Nia adalah anggota klub robotik. Apa yang pasti benar?

A. Nia tidak memakai kartu.  
B. Nia memakai kartu biru.  
C. Semua pemakai kartu biru adalah anggota klub robotik.  
D. Nia adalah ketua klub robotik.  

**Kunci:** B  
**Pembahasan:** Aturan berlaku untuk semua anggota klub, termasuk Nia.

#### 5. Menguraikan tugas
**Topik:** Dekomposisi | **Jenis:** Trivia | **Tingkat:** Mudah

Apa sebutan untuk memecah masalah besar menjadi tugas-tugas kecil yang lebih mudah ditangani?

A. Penguapan  
B. Penyuntingan  
C. Pengukuran  
D. Dekomposisi  

**Kunci:** D  
**Pembahasan:** Dekomposisi membagi masalah menjadi bagian-bagian yang lebih sederhana.

#### 6. Barisan berlipat
**Topik:** Pola bilangan | **Jenis:** Pilihan ganda | **Tingkat:** Mudah

Mulai dari 3, setiap suku dikalikan 2 untuk memperoleh suku berikutnya: 3, 6, 12, 24, ... . Berapa suku selanjutnya?

A. 48  
B. 42  
C. 26  
D. 36  

**Kunci:** A  
**Pembahasan:** 24 × 2 = 48.

#### 7. Hari kegiatan
**Topik:** Pola hari | **Jenis:** Pilihan ganda | **Tingkat:** Mudah

Latihan dilakukan setiap dua hari sekali. Jika latihan pertama hari Senin, pada hari apa latihan berikutnya?

A. Jumat  
B. Kamis  
C. Selasa  
D. Rabu  

**Kunci:** D  
**Pembahasan:** Dua hari setelah Senin adalah Rabu.

#### 8. Analogi
**Topik:** Hubungan fungsi | **Jenis:** Pilihan ganda | **Tingkat:** Mudah

Pensil digunakan untuk menulis, seperti gunting digunakan untuk ...

A. mengukur panjang  
B. menimbang  
C. menghapus  
D. memotong  

**Kunci:** D  
**Pembahasan:** Hubungan yang dipakai adalah alat dan fungsi utamanya.

#### 9. Kotak benda
**Topik:** Deduksi | **Jenis:** Pilihan ganda | **Tingkat:** Mudah

Sebuah kotak hanya berisi bola merah dan bola putih. Tidak ada bola merah di dalamnya. Warna apa yang pasti dimiliki setiap bola di kotak itu?

A. Biru  
B. Putih  
C. Merah atau biru  
D. Merah  

**Kunci:** B  
**Pembahasan:** Dari dua warna yang mungkin, hanya putih yang tersisa.

#### 10. Informasi penting
**Topik:** Memilih informasi | **Jenis:** Pilihan ganda | **Tingkat:** Mudah

Untuk menentukan jumlah botol yang dibutuhkan bagi 24 siswa jika setiap siswa mendapat satu botol, informasi mana yang paling diperlukan?

A. Jumlah siswa dan jumlah botol per siswa  
B. Warna tas siswa  
C. Warna dinding kelas  
D. Nama guru kelas  

**Kunci:** A  
**Pembahasan:** Jumlah siswa dan kebutuhan per siswa menentukan jumlah botol.

#### 11. Selisih meningkat
**Topik:** Pola bilangan | **Jenis:** Pilihan ganda | **Tingkat:** Sedang

Barisan dimulai dari 2. Untuk mendapatkan suku berikutnya, tambahkan berturut-turut 3, 5, 7, 9, dan seterusnya dengan bilangan ganjil berikutnya. Berapa suku setelah 2, 5, 10, 17, 26?

A. 36  
B. 39  
C. 37  
D. 35  

**Kunci:** C  
**Pembahasan:** Penambahan selanjutnya adalah 11, sehingga 26 + 11 = 37.

#### 12. Jadwal piket
**Topik:** Urutan dan syarat | **Jenis:** Pilihan ganda | **Tingkat:** Sedang

Alya, Bayu, dan Citra piket pada Senin, Selasa, dan Rabu, masing-masing satu hari berbeda. Alya piket sebelum Bayu. Citra piket hari Selasa. Siapa yang piket hari Rabu?

A. Bayu  
B. Citra  
C. Tidak dapat ditentukan  
D. Alya  

**Kunci:** A  
**Pembahasan:** Senin dan Rabu tersisa untuk Alya dan Bayu. Karena Alya lebih dulu, Bayu piket Rabu.

#### 13. Dua aturan sekaligus
**Topik:** Himpunan | **Jenis:** Pilihan ganda | **Tingkat:** Sedang

Di antara bilangan 12, 15, 18, dan 21, bilangan manakah yang genap sekaligus lebih besar dari 15?

A. 21  
B. 15  
C. 18  
D. 12  

**Kunci:** C  
**Pembahasan:** Hanya 18 yang memenuhi kedua syarat.

#### 14. Pola kursi
**Topik:** Barisan aritmetika | **Jenis:** Pilihan ganda | **Tingkat:** Sedang

Baris pertama memiliki 5 kursi. Setiap baris berikutnya memiliki 2 kursi lebih banyak daripada baris sebelumnya. Berapa kursi pada baris keenam?

A. 12  
B. 15  
C. 17  
D. 13  

**Kunci:** B  
**Pembahasan:** Dari baris pertama ke keenam terdapat lima penambahan: 5 + 5 × 2 = 15.

#### 15. Kesimpulan yang sah
**Topik:** Logika pernyataan | **Jenis:** Pilihan ganda | **Tingkat:** Sedang

Jika hujan, lapangan basah. Saat ini lapangan tidak basah. Apa yang pasti benar berdasarkan pernyataan tersebut?

A. Lapangan selalu kering.  
B. Saat ini tidak hujan.  
C. Tadi lapangan disiram.  
D. Saat ini hujan deras.  

**Kunci:** B  
**Pembahasan:** Jika hujan pasti basah; karena tidak basah, syarat hujan tidak terjadi.

#### 16. Bilangan dua digit
**Topik:** Penalaran angka | **Jenis:** Pilihan ganda | **Tingkat:** Sedang

Sebuah bilangan dua digit memiliki jumlah digit 11. Digit puluhannya 3 lebih besar daripada digit satuannya. Bilangan apakah itu?

A. 74  
B. 65  
C. 83  
D. 47  

**Kunci:** A  
**Pembahasan:** 7 + 4 = 11 dan 7 tiga lebih besar daripada 4, jadi bilangannya 74.

#### 17. Merencanakan kegiatan
**Topik:** Dekomposisi dan hubungan antarbagian | **Jenis:** Pilihan ganda | **Tingkat:** Sedang

Kelas ingin menyiapkan konsumsi untuk 30 peserta. Setiap peserta mendapat dua roti. Setelah menentukan jumlah roti, langkah mana membantu mengetahui biaya total?

A. Menanyakan warna kesukaan peserta  
B. Mengalikan jumlah roti dengan harga satu roti  
C. Menghitung jumlah kursi di kelas  
D. Mengurangi jumlah peserta dengan jumlah meja  

**Kunci:** B  
**Pembahasan:** Hitung 30 × 2 roti, lalu kalikan hasilnya dengan harga satu roti untuk memperoleh biaya total.

#### 18. Menemukan posisi
**Topik:** Urutan | **Jenis:** Pilihan ganda | **Tingkat:** Sedang

Dalam antrean empat orang dari depan ke belakang, Dini tepat di belakang Andi. Beni berada paling belakang. Caca berada di depan Andi. Siapa yang berada pada posisi kedua?

A. Beni  
B. Dini  
C. Andi  
D. Caca  

**Kunci:** C  
**Pembahasan:** Urutannya Caca, Andi, Dini, Beni. Jadi Andi berada di posisi kedua.

#### 19. Kode huruf
**Topik:** Pola huruf | **Jenis:** Pilihan ganda | **Tingkat:** Sedang

Pada kode ini, setiap huruf diganti dengan huruf berikutnya dalam alfabet: A menjadi B, B menjadi C, dan seterusnya; Z menjadi A. Jika kata ASLI dikodekan, apa hasilnya?

A. ATLI  
B. BTKJ  
C. BTMJ  
D. BRMJ  

**Kunci:** C  
**Pembahasan:** A → B, S → T, L → M, dan I → J, sehingga hasilnya BTMJ.

#### 20. Kesimpulan tentang anggota
**Topik:** Penalaran himpunan | **Jenis:** Pilihan ganda | **Tingkat:** Sedang

Semua anggota tim debat adalah siswa kelas VIII. Sebagian anggota tim debat mengikuti klub musik. Kesimpulan mana yang pasti benar?

A. Semua anggota klub musik adalah anggota tim debat.  
B. Tidak ada anggota tim debat yang mengikuti klub musik.  
C. Sebagian siswa kelas VIII mengikuti klub musik.  
D. Semua siswa kelas VIII mengikuti klub musik.  

**Kunci:** C  
**Pembahasan:** Anggota tim debat yang mengikuti klub musik termasuk siswa kelas VIII, sehingga setidaknya sebagian siswa kelas VIII mengikuti klub musik.

### Sumber

4. [OpenStax — Key Concepts: Sequences](https://openstax.org/books/algebra-and-trigonometry/pages/13-key-concepts): konsep beda tetap dan rasio tetap sebagai landasan soal pola.
5. [Math is Fun — Logic Puzzles](https://www.mathsisfun.com/puzzles/logic-puzzles-index.html): rujukan umum variasi teka-teki logika.

---

## Critical Science Investigation

Sebanyak 20 soal orisinal: 10 mudah dan 10 sedang, masing-masing terdiri atas 5 soal matematika dan 5 soal IPA. Pilih satu jawaban yang paling tepat. Angka dan data percobaan dalam soal merupakan data rekaan untuk latihan.

### Tingkat mudah

#### 1. Bibit yang tumbuh

**Topik:** Persentase | **Jenis:** Analisis data | **Tingkat:** Mudah

Dari 20 biji yang ditanam, 15 tumbuh. Berapa persen biji yang tumbuh?

A. 25%  
B. 80%  
C. 75%  
D. 50%  

**Kunci:** C  
**Pembahasan:** 15 ÷ 20 × 100% = 75%.

#### 2. Rata-rata tinggi kecambah

**Topik:** Rata-rata | **Jenis:** Analisis data | **Tingkat:** Mudah

Tinggi tiga kecambah adalah 4 cm, 6 cm, dan 8 cm. Berapa rata-rata tingginya?

A. 8 cm  
B. 7 cm  
C. 5 cm  
D. 6 cm  

**Kunci:** D  
**Pembahasan:** (4 + 6 + 8) ÷ 3 = 6 cm.

#### 3. Sampel manik-manik

**Topik:** Peluang | **Jenis:** Penalaran | **Tingkat:** Mudah

Sebuah kantong berisi 3 manik merah dan 2 manik biru yang sama bentuk dan ukurannya. Satu manik diambil secara acak. Berapa peluang terambil manik biru?

A. 1/5  
B. 3/5  
C. 2/5  
D. 2/3  

**Kunci:** C  
**Pembahasan:** Ada 2 manik biru dari 5 manik yang sama mungkin terambil, sehingga peluangnya 2/5.

#### 4. Perjalanan sepeda

**Topik:** Laju | **Jenis:** Pemecahan masalah | **Tingkat:** Mudah

Pesepeda menempuh 12 km dalam 2 jam. Berapa laju rata-ratanya?

A. 24 km/jam  
B. 6 km/jam  
C. 10 km/jam  
D. 4 km/jam  

**Kunci:** B  
**Pembahasan:** Laju rata-rata = jarak ÷ waktu = 12 ÷ 2 = 6 km/jam.

#### 5. Campuran warna

**Topik:** Perbandingan | **Jenis:** Pemecahan masalah | **Tingkat:** Mudah

Campuran dibuat dari 2 sendok cairan biru dan 3 sendok cairan kuning. Jika digunakan 4 sendok cairan biru dan perbandingan tetap sama, berapa sendok cairan kuning yang diperlukan?

A. 6  
B. 5  
C. 4  
D. 3  

**Kunci:** A  
**Pembahasan:** Cairan biru menjadi dua kali lipat, sehingga cairan kuning juga menjadi 3 × 2 = 6 sendok.

#### 6. Tetes di luar gelas

**Topik:** Perubahan wujud air | **Jenis:** Investigasi | **Tingkat:** Mudah

Bagian luar gelas berisi es menjadi basah, padahal gelas tidak bocor. Dari mana tetesan air itu terutama berasal?

A. Udara yang berubah seluruhnya menjadi air  
B. Uap air di udara yang mengembun pada permukaan gelas  
C. Air dari dalam gelas yang meresap melalui kaca utuh  
D. Es yang menembus dinding gelas  

**Kunci:** B  
**Pembahasan:** Uap air di udara mendingin di dekat permukaan gelas dan mengembun menjadi air cair. [1]

#### 7. Cahaya Bulan

**Topik:** Tata surya | **Jenis:** Trivia | **Tingkat:** Mudah

Mengapa Bulan tampak bercahaya dari Bumi?

A. Bulan menghasilkan cahaya seperti Matahari  
B. Bulan menghasilkan cahaya dari awan  
C. Bulan memantulkan cahaya dari inti Bumi  
D. Bulan memantulkan cahaya Matahari  

**Kunci:** D  
**Pembahasan:** Cahaya Bulan yang kita lihat adalah cahaya Matahari yang dipantulkan permukaan Bulan. [2]

#### 8. Rantai makanan

**Topik:** Ekosistem | **Jenis:** Trivia | **Tingkat:** Mudah

Dalam rantai makanan rumput → belalang → katak, organisme manakah yang merupakan produsen?

A. Belalang  
B. Rumput  
C. Katak  
D. Belalang dan katak  

**Kunci:** B  
**Pembahasan:** Rumput membuat makanan melalui fotosintesis dan berperan sebagai produsen. [3]

#### 9. Uji cahaya

**Topik:** Rancangan percobaan | **Jenis:** Investigasi | **Tingkat:** Mudah

Siswa ingin membandingkan pertumbuhan dua tanaman sejenis dengan jumlah air sama. Tanaman pertama mendapat cahaya lebih banyak daripada tanaman kedua. Faktor apa yang sengaja dibedakan?

A. Cara mengukur tinggi  
B. Jenis tanaman  
C. Jumlah air  
D. Banyaknya cahaya  

**Kunci:** D  
**Pembahasan:** Banyaknya cahaya adalah faktor yang diubah untuk melihat hubungannya dengan pertumbuhan.

#### 10. Bahan fotosintesis

**Topik:** Fotosintesis | **Jenis:** Trivia | **Tingkat:** Mudah

Gas apakah yang digunakan tumbuhan dalam proses fotosintesis?

A. Nitrogen  
B. Karbon dioksida  
C. Oksigen  
D. Helium  

**Kunci:** B  
**Pembahasan:** Fotosintesis menggunakan karbon dioksida dan air, dengan energi cahaya. [4]

### Tingkat sedang

#### 11. Membandingkan keberhasilan

**Topik:** Persentase | **Jenis:** Analisis data | **Tingkat:** Sedang

Pada kelompok P, 18 dari 24 biji tumbuh. Pada kelompok Q, 16 dari 20 biji tumbuh. Kelompok mana yang memiliki persentase tumbuh lebih tinggi dan berapa selisihnya dalam poin persentase?

A. Q, lebih tinggi 5 poin persentase  
B. P, lebih tinggi 5 poin persentase  
C. P, lebih tinggi 10 poin persentase  
D. Q, lebih tinggi 10 poin persentase  

**Kunci:** A  
**Pembahasan:** P = 18/24 = 75%, sedangkan Q = 16/20 = 80%. Selisihnya 5 poin persentase.

#### 12. Data yang belum tercatat

**Topik:** Rata-rata | **Jenis:** Pemecahan masalah | **Tingkat:** Sedang

Rata-rata suhu yang tercatat selama 4 hari adalah 27 °C. Tiga catatan pertama adalah 26 °C, 28 °C, dan 25 °C. Berapa suhu pada hari keempat?

A. 28 °C  
B. 30 °C  
C. 27 °C  
D. 29 °C  

**Kunci:** D  
**Pembahasan:** Jumlah seluruh catatan = 4 × 27 = 108 °C. Catatan keempat = 108 − (26 + 28 + 25) = 29 °C.

#### 13. Mengambil sampel dua kali

**Topik:** Peluang | **Jenis:** Penalaran | **Tingkat:** Sedang

Dalam kantong terdapat 3 kartu merah dan 2 kartu biru yang identik selain warnanya. Dua kartu diambil secara acak satu per satu tanpa pengembalian. Berapa peluang kartu pertama merah dan kartu kedua biru?

A. 3/5  
B. 2/5  
C. 1/5  
D. 3/10  

**Kunci:** D  
**Pembahasan:** Peluang merah pertama 3/5; setelah itu tersisa 2 kartu biru dari 4 kartu. Peluangnya 3/5 × 2/4 = 3/10.

#### 14. Membandingkan laju penyaringan

**Topik:** Laju | **Jenis:** Analisis data | **Tingkat:** Sedang

Alat P menyaring 600 mL air dalam 4 menit, sedangkan alat Q menyaring 700 mL dalam 5 menit. Berdasarkan laju rata-ratanya, pernyataan mana yang benar?

A. Q lebih cepat 10 mL/menit  
B. P lebih cepat 25 mL/menit  
C. Keduanya sama cepat  
D. P lebih cepat 10 mL/menit  

**Kunci:** D  
**Pembahasan:** Laju P = 150 mL/menit dan Q = 140 mL/menit. P lebih cepat 10 mL/menit.

#### 15. Skala denah

**Topik:** Skala dan satuan | **Jenis:** Pemecahan masalah | **Tingkat:** Sedang

Pada denah berskala 1 : 2.000, jarak lurus antara kolam dan kebun adalah 3,5 cm. Berapa jarak sebenarnya?

A. 7 m  
B. 35 m  
C. 70 m  
D. 700 m  

**Kunci:** C  
**Pembahasan:** Jarak sebenarnya 3,5 × 2.000 = 7.000 cm = 70 m.

#### 16. Menguji pengaruh pupuk

**Topik:** Variabel percobaan | **Jenis:** Investigasi | **Tingkat:** Sedang

Untuk menguji pengaruh pupuk terhadap pertumbuhan, siswa memiliki dua kelompok tanaman sejenis dan berukuran awal serupa. Rancangan mana yang paling tepat?

A. Beri pupuk pada kedua kelompok; bedakan jumlah air  
B. Gunakan jenis tanaman berbeda; beri pupuk pada keduanya  
C. Beri pupuk hanya pada satu kelompok; samakan air, cahaya, dan jenis tanah  
D. Beri pupuk hanya pada satu kelompok; bedakan juga cahaya dan jenis tanah  

**Kunci:** C  
**Pembahasan:** Dengan kondisi lain dibuat sama, perbedaan pemberian pupuk dapat diuji lebih jelas sebagai faktor yang memengaruhi pertumbuhan.

#### 17. Menilai kesimpulan percobaan

**Topik:** Interpretasi data | **Jenis:** Evaluasi bukti | **Tingkat:** Sedang

Dua tanaman sejenis diamati selama seminggu. Tanaman yang mendapat lebih banyak cahaya tumbuh 4 cm dan tanaman lain tumbuh 2 cm. Namun, tanaman pertama juga disiram lebih banyak. Kesimpulan mana yang paling didukung?

A. Cahaya pasti satu-satunya penyebab perbedaan pertumbuhan  
B. Semua tanaman selalu tumbuh 4 cm per minggu  
C. Pengaruh cahaya belum dapat dipisahkan dari pengaruh jumlah air  
D. Air pasti tidak memengaruhi pertumbuhan  

**Kunci:** C  
**Pembahasan:** Cahaya dan air berubah bersamaan, sehingga data ini tidak dapat memisahkan pengaruh keduanya.

#### 18. Pengamatan pengembunan

**Topik:** Siklus air | **Jenis:** Investigasi | **Tingkat:** Sedang

Dua gelas kaca kering diletakkan di ruangan yang sama. Gelas P diisi air es dan gelas Q diisi air bersuhu ruangan. Setelah beberapa menit, tetesan muncul di bagian luar P, tetapi tidak terlihat pada Q. Penjelasan terbaik adalah ...

A. Air dari P menembus kaca lebih cepat daripada air dari Q  
B. Gelas P menghasilkan air baru dari kaca  
C. Permukaan P yang dingin menyebabkan sebagian uap air di udara mengembun  
D. Udara di sekitar P berubah seluruhnya menjadi cair  

**Kunci:** C  
**Pembahasan:** Permukaan dingin dapat mendinginkan uap air di sekitarnya sehingga mengembun menjadi tetesan. [1]

#### 19. Fase Bulan

**Topik:** Fase Bulan | **Jenis:** Penalaran | **Tingkat:** Sedang

Seorang siswa menyatakan bahwa fase Bulan yang berubah setiap bulan selalu disebabkan oleh bayangan Bumi yang menutupi Bulan. Penjelasan mana yang lebih tepat?

A. Cahaya Matahari pada Bulan selalu padam sebagian setiap malam  
B. Bentuk Bulan benar-benar berubah setiap malam  
C. Awan selalu menutupi Bulan dengan pola yang sama setiap bulan  
D. Saat Bulan mengorbit Bumi, bagian permukaan Bulan yang diterangi dan terlihat dari Bumi berubah  

**Kunci:** D  
**Pembahasan:** Perubahan posisi Bulan membuat bagian Bulan yang diterangi Matahari dan terlihat dari Bumi berubah. Bayangan Bumi menyebabkan gerhana Bulan, bukan fase bulanan biasa. [2]

#### 20. Aliran energi

**Topik:** Ekosistem | **Jenis:** Penalaran | **Tingkat:** Sedang

Pada model rantai makanan rumput → belalang → katak, energi tersedia berkurang pada setiap perpindahan ke tingkat berikutnya. Mengapa energi yang tersedia bagi katak lebih sedikit daripada energi pada rumput?

A. Seluruh energi rumput berpindah ke katak tanpa melalui belalang  
B. Sebagian energi digunakan organisme dan dilepas sebagai panas pada setiap tingkat  
C. Katak menghasilkan semua energinya sendiri melalui fotosintesis  
D. Energi bertambah setiap kali berpindah tingkat  

**Kunci:** B  
**Pembahasan:** Sebagian energi digunakan dalam aktivitas kehidupan dan dilepas sebagai panas, sehingga tidak seluruh energi tersedia bagi tingkat berikutnya. [3]

### Sumber

Sumber berikut menjadi rujukan konsep; seluruh konteks dan angka soal disusun untuk draf ini.

1. [U.S. Geological Survey — Glossary of Water Cycle Terms](https://www.usgs.gov/glossary/glossary-water-cycle-terms) — penguapan dan pengembunan.
2. [NASA Science — Moon Phases](https://science.nasa.gov/moon/moon-phases/) — cahaya dan fase Bulan.
3. [OpenStax — Energy Flow through Ecosystems](https://openstax.org/books/concepts-biology/pages/20-1-energy-flow-through-ecosystems) — produsen, rantai makanan, dan aliran energi.
4. [OpenStax — Overview of Photosynthesis](https://openstax.org/books/biology-2e/pages/8-1-overview-of-photosynthesis) — bahan dan energi fotosintesis.
5. [OpenStax — Averages and Probability](https://openstax.org/books/prealgebra-2e/pages/5-5-averages-and-probability) — rata-rata dan peluang.
6. [OpenStax — Solve Proportions and their Applications](https://openstax.org/books/prealgebra-2e/pages/6-5-solve-proportions-and-their-applications) — perbandingan senilai dan persentase.
7. [OpenStax — Ratios and Rate](https://openstax.org/books/prealgebra-2e/pages/5-6-ratios-and-rate) — rasio dan laju.

---

## Penelitian dan KTI ringkas

Semua soal berbentuk pilihan ganda dengan satu jawaban terbaik. Soal dan contoh disusun secara orisinal; sumber konsep tercantum di bagian akhir.

### Soal

#### 1
**Topik:** Observasi  
**Jenis:** Konsep  
**Tingkat:** Mudah

Nina menghitung jumlah kupu-kupu yang terlihat di taman sekolah selama 10 menit dan mencatatnya. Kegiatan pengumpulan data ini disebut apa?

A. Kutipan  
B. Observasi  
C. Kesimpulan  
D. Daftar pustaka  

**Kunci:** B  
**Pembahasan:** Observasi dilakukan dengan mengamati objek atau kejadian dan mencatat informasi yang diperoleh. [1]

#### 2
**Topik:** Hipotesis  
**Jenis:** Konsep  
**Tingkat:** Mudah

Apa yang dimaksud dengan hipotesis dalam penelitian eksperimen?

A. Hasil pengamatan yang sudah pasti benar  
B. Dugaan sementara yang dapat diuji  
C. Alat untuk mengukur panjang  
D. Daftar seluruh sumber yang dibaca  

**Kunci:** B  
**Pembahasan:** Hipotesis adalah dugaan atau prediksi yang dapat diuji dengan penelitian. [2]

#### 3
**Topik:** Struktur karya tulis ilmiah  
**Jenis:** Trivia  
**Tingkat:** Mudah

Bagian karya tulis ilmiah yang merangkum tujuan, metode, hasil, dan kesimpulan disebut apa?

A. Lampiran  
B. Judul tabel  
C. Daftar isi  
D. Abstrak  

**Kunci:** D  
**Pembahasan:** Abstrak menyajikan ringkasan pokok penelitian agar pembaca cepat memahami isinya. [3]

#### 4
**Topik:** Pengumpulan data  
**Jenis:** Penerapan  
**Tingkat:** Mudah

Untuk mengetahui pendapat petugas perpustakaan tentang jam kunjungan, cara yang paling langsung adalah ...

A. mengukur lebar rak  
B. mewawancarai petugas perpustakaan  
C. memotret halaman sekolah  
D. menghitung jumlah meja  

**Kunci:** B  
**Pembahasan:** Wawancara memungkinkan peneliti bertanya langsung kepada orang yang pendapatnya ingin diketahui. [4]

#### 5
**Topik:** Sitasi  
**Jenis:** Trivia  
**Tingkat:** Mudah

Mengapa penulis mencantumkan sumber ketika memakai gagasan orang lain dalam karya ilmiah?

A. Agar asal gagasan dapat dikenali dan diperiksa  
B. Agar tidak perlu membaca sumber itu  
C. Agar jumlah halaman selalu bertambah  
D. Agar hasil penelitian otomatis benar  

**Kunci:** A  
**Pembahasan:** Sitasi memberi pengakuan kepada sumber dan membantu pembaca menemukan informasi yang digunakan. [5]

#### 6
**Topik:** Bagian metode  
**Jenis:** Konsep  
**Tingkat:** Mudah

Dalam laporan penelitian, bagian metode terutama menjelaskan ...

A. nama pembaca laporan  
B. judul buku yang akan dibaca nanti  
C. langkah dan cara penelitian dilakukan  
D. ucapan terima kasih penulis  

**Kunci:** C  
**Pembahasan:** Bagian metode menjelaskan bagaimana penelitian dilakukan, termasuk cara memperoleh data. [4]

#### 7
**Topik:** Variabel bebas  
**Jenis:** Penerapan  
**Tingkat:** Sedang

Raka menanam kacang sejenis dalam pot yang sama. Ia memberi satu kelompok 100 mL air dan kelompok lain 200 mL air setiap hari, lalu mengukur tinggi tanaman setelah dua minggu. Kondisi lain dibuat sama. Apa variabel bebasnya?

A. Tinggi tanaman setelah dua minggu  
B. Ukuran pot  
C. Jenis kacang  
D. Jumlah air per hari  

**Kunci:** D  
**Pembahasan:** Jumlah air sengaja diubah oleh Raka, sedangkan tinggi tanaman diukur sebagai hasilnya. [6]

#### 8
**Topik:** Variabel kontrol  
**Jenis:** Penerapan  
**Tingkat:** Sedang

Siswa menguji pengaruh lama penyinaran terhadap pertumbuhan tanaman sejenis. Agar perbandingan lebih adil, apa yang sebaiknya dibuat sama pada setiap kelompok?

A. Hasil pengukuran yang dicatat  
B. Jumlah air yang diberikan setiap hari  
C. Tinggi akhir tanaman yang belum diketahui  
D. Lama penyinaran yang sedang diuji  

**Kunci:** B  
**Pembahasan:** Jumlah air dijaga sama sebagai variabel kontrol agar perbedaan perlakuan yang diuji adalah lama penyinaran. [6]

#### 9
**Topik:** Sumber primer  
**Jenis:** Penerapan  
**Tingkat:** Sedang

Untuk meneliti pendapat siswa kelas VIII tentang kantin pada bulan ini, manakah contoh sumber primer yang paling langsung?

A. Buku resep makanan umum  
B. Kamus arti kata “kantin”  
C. Artikel yang merangkum penelitian kantin di sekolah lain  
D. Jawaban angket yang diisi siswa kelas VIII bulan ini  

**Kunci:** D  
**Pembahasan:** Jawaban angket tersebut merupakan data langsung dari siswa yang pendapatnya diteliti. Jenis sumber bergantung pada pertanyaan penelitian. [7]

#### 10
**Topik:** Kejujuran ilmiah  
**Jenis:** Penerapan  
**Tingkat:** Sedang

Dita membaca penjelasan tentang sampah dari sebuah artikel, lalu menuliskan kembali gagasannya dengan kata-kata sendiri dalam laporan. Apa yang harus ia lakukan?

A. Menyalin seluruh artikel tanpa keterangan  
B. Menghapus nama penulis dari catatannya  
C. Mencantumkan sumber gagasan tersebut  
D. Mengaku bahwa gagasan itu miliknya  

**Kunci:** C  
**Pembahasan:** Gagasan orang lain tetap perlu diberi sitasi meskipun sudah ditulis ulang dengan kata-kata sendiri. [8]

#### 11
**Topik:** Kesimpulan berdasarkan data  
**Jenis:** Analisis  
**Tingkat:** Sedang

Dalam percobaan satu kelas, tiga biji kacang di tempat terang tumbuh setinggi rata-rata 6 cm dan tiga biji di tempat gelap rata-rata 8 cm setelah tujuh hari. Kesimpulan yang paling sesuai adalah ...

A. Semua jenis tanaman selalu lebih tinggi di tempat gelap  
B. Hasilnya membuktikan semua tanaman sehat di tempat gelap  
C. Cahaya pasti tidak berpengaruh pada tanaman apa pun  
D. Pada percobaan ini, rata-rata tinggi kelompok gelap lebih besar 2 cm  

**Kunci:** D  
**Pembahasan:** Selisih rata-rata adalah 8 − 6 = 2 cm. Data terbatas pada kelompok dan kondisi percobaan tersebut. [9]

#### 12
**Topik:** Hasil penelitian  
**Jenis:** Trivia  
**Tingkat:** Sedang

Dalam laporan yang memisahkan bagian hasil dan pembahasan, di bagian mana tabel jumlah sampah yang terkumpul setiap hari paling tepat disajikan sebagai temuan?

A. Hasil penelitian  
B. Judul  
C. Kata pengantar  
D. Daftar pustaka  

**Kunci:** A  
**Pembahasan:** Bagian hasil menyajikan temuan penelitian, termasuk data dalam tabel; pembahasan dapat menguraikan maknanya. [4]

### Sumber

1. Science Buddies, [The Scientific Method](https://www.sciencebuddies.org/teacher-resources/scientific-method-poster-2015.pdf) — observasi dan percobaan.
2. Science Buddies, [Hypothesis](https://www.sciencebuddies.org/Files/704/4/SciF_Project_Guide_Hypothesis.pdf) — hipotesis yang dapat diuji.
3. USC Libraries, [The Abstract](https://libguides.usc.edu/writingguide/abstract) — isi abstrak penelitian.
4. USC Libraries, [Reading Scholarly Articles](https://libguides.usc.edu/evaluate/scholarlyarticles) dan [Reading Research Effectively](https://libguides.usc.edu/writingguide/readingresearch) — metode, wawancara, hasil, dan pembahasan.
5. USC Libraries, [Citing Sources](https://libguides.usc.edu/writingguide/citingsources) — tujuan sitasi.
6. Science Buddies, [Variables & Hypothesis Worksheet](https://www.sciencebuddies.org/science-fair-projects/science-fair/project-variables-hypothesis-worksheet.pdf) dan [Experimental Procedure](https://www.sciencebuddies.org/Files/700/4/SciF_Project_Guide_Experimental_Procedure.pdf) — variabel dan kondisi yang dikendalikan.
7. USC Libraries, [Primary Sources](https://libguides.usc.edu/writingguide/primarysources) — sumber primer sesuai konteks penelitian.
8. USC Libraries, [The Literature Review](https://libguides.usc.edu/writingguide/literaturereview) — parafrasa dan sitasi.
9. USC Libraries, [The Results](https://libguides.usc.edu/writingguide/results) — pelaporan temuan sesuai data dan keterbatasannya.

---

## Pembuatan video

Delapan soal pilihan ganda untuk siswa SMP. Pilih satu jawaban yang paling tepat.

### 1. Rencana gambar

**Topik:** Perencanaan video  
**Jenis:** Trivia pilihan ganda  
**Tingkat:** Mudah

Apa nama rangkaian sketsa yang membantu merencanakan urutan adegan sebelum pengambilan gambar?

A. Subtitle  
B. Tripod  
C. Mikrofon  
D. Storyboard  

**Kunci:** D  
**Pembahasan:** Storyboard membantu merencanakan apa yang akan direkam dan dimasukkan ke dalam video. [1]

### 2. Menyusun klip

**Topik:** Penyuntingan video  
**Jenis:** Trivia pilihan ganda  
**Tingkat:** Mudah

Di bagian mana dalam aplikasi penyunting video kita biasanya menyusun klip sesuai urutan waktu?

A. Lensa  
B. Mikrofon  
C. Timeline atau linimasa  
D. Baterai  

**Kunci:** C  
**Pembahasan:** Linimasa adalah tempat menyusun klip dan melihatnya dalam urutan waktu. [2]

### 3. Gerakan kamera

**Topik:** Teknik kamera  
**Jenis:** Trivia pilihan ganda  
**Tingkat:** Mudah

Kamera diputar mendatar dari kiri ke kanan dari posisi tetap. Apa nama gerakan ini?

A. Trim  
B. Close-up  
C. Storyboard  
D. Panning  

**Kunci:** D  
**Pembahasan:** Panning adalah gerakan memutar kamera secara mendatar dari posisi tetap. [3]

### 4. Gambar yang stabil

**Topik:** Pengambilan gambar  
**Jenis:** Penerapan pilihan ganda  
**Tingkat:** Mudah

Saat merekam teman berpidato, tangan Dita mudah gemetar. Apa yang paling membantu agar gambar lebih stabil?

A. Menutup lensa dengan jari  
B. Memutar musik lebih keras  
C. Menggoyangkan ponsel lebih cepat  
D. Meletakkan ponsel pada penyangga yang kokoh  

**Kunci:** D  
**Pembahasan:** Penyangga yang kokoh membantu menjaga ponsel tetap stabil selama merekam. [1]

### 5. Memperlihatkan lokasi

**Topik:** Ukuran gambar  
**Jenis:** Penerapan pilihan ganda  
**Tingkat:** Sedang

Pada awal video, Raka ingin memperlihatkan seorang siswa sekaligus hampir seluruh halaman sekolah di sekelilingnya. Pilihan gambar mana yang paling sesuai?

A. Extreme close-up yang hanya memperlihatkan mata siswa  
B. Wide shot yang memperlihatkan siswa dan lingkungan secara luas  
C. Gambar yang hanya memperlihatkan ujung sepatu siswa  
D. Close-up yang memenuhi gambar dengan wajah siswa  

**Kunci:** B  
**Pembahasan:** Wide shot memperlihatkan lingkungan secara luas sehingga penonton dapat mengenali tempat kejadian. [4]

### 6. Memendekkan rekaman

**Topik:** Penyuntingan video  
**Jenis:** Penerapan pilihan ganda  
**Tingkat:** Sedang

Awal sebuah klip berisi lima detik saat kamera belum siap. Bagian selanjutnya sudah baik. Tindakan apa yang paling tepat untuk menghilangkan bagian awal itu dari urutan video?

A. Menambahkan judul di atas klip  
B. Memutar kamera ke kanan  
C. Menambah volume suara  
D. Melakukan trim pada awal klip  

**Kunci:** D  
**Pembahasan:** Trim mengatur titik awal atau akhir klip yang dipakai dalam urutan video. [5]

### 7. Suara wawancara

**Topik:** Perekaman suara  
**Jenis:** Penerapan pilihan ganda  
**Tingkat:** Sedang

Suara narasumber kurang jelas karena mikrofon berada jauh darinya. Jika alat dan ruangan tetap sama, tindakan mana yang paling tepat dicoba saat merekam ulang?

A. Mendekatkan mikrofon ke narasumber dan mengarahkannya dengan tepat  
B. Menutup mikrofon dengan tangan  
C. Mengarahkan mikrofon menjauh dari narasumber  
D. Menjauhkan mikrofon lagi  

**Kunci:** A  
**Pembahasan:** Penempatan mikrofon lebih dekat dan mengarah ke pembicara membantu menangkap suara pembicara serta mengurangi pengaruh suara dari arah lain. [6]

### 8. Musik untuk video

**Topik:** Hak cipta  
**Jenis:** Penerapan pilihan ganda  
**Tingkat:** Sedang

Sebuah kelompok akan mengunggah video ke YouTube dan ingin menambahkan lagu milik orang lain. Pilihan mana yang memberi dasar izin paling jelas untuk penggunaan tersebut?

A. Menggunakan lagu karena sudah banyak dipakai orang lain  
B. Menggunakan lagu karena durasinya kurang dari satu menit  
C. Menggunakan lagu karena nama penyanyinya dicantumkan  
D. Menggunakan lagu setelah memperoleh izin pemegang hak untuk penggunaan dan pengunggahan tersebut  

**Kunci:** D  
**Pembahasan:** Izin yang mencakup penggunaan dan pengunggahan memberikan dasar yang jelas; durasi pendek, popularitas, atau mencantumkan nama saja tidak otomatis memberikan izin. [7]

### Sumber

1. [YouTube for Nonprofits: panduan membuat video](https://help.youtube.com/nonprofits/resources/how-to-guide/get-your-nonprofit-on-youtube/) — storyboard dan kestabilan rekaman.
2. [Adobe: pengantar linimasa video](https://www.adobe.com/creativecloud/video/discover/video-timeline.html) — fungsi linimasa.
3. [Adobe Stock: panduan metadata video](https://adobestock.adobe.com/rs/269-YNG-601/images/Adobe-Stock-Metadata-Field-Guide-v2.pdf) — definisi panning, halaman 63.
4. [Adobe: jenis ukuran dan sudut pengambilan gambar](https://www.adobe.com/creativecloud/video/production/cinematography/camera-shots-and-angles.html) — fungsi wide shot.
5. [Adobe: memotong dan memendekkan klip](https://helpx.adobe.com/ph_fil/premiere-pro/how-to/trim-video-clips.html) — fungsi trim.
6. [Shure: panduan perekaman video MOTIV](https://www.shure.com/en-US/docs/guide/MOTIV-VIDEO) — posisi mikrofon terhadap sumber suara.
7. [YouTube: Persyaratan Layanan](https://www.youtube.com/t/terms) — penggunaan materi milik pihak lain harus memiliki izin atau dasar hak lainnya.
