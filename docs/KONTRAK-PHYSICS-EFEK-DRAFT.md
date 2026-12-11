# Kontrak awal physics untuk efek yang ditunda

Status: rancangan untuk review D1/D2/D5; belum merupakan kapabilitas yang
tersedia. `magnet`, `special_block`, dan modifier stabilitas tidak boleh
dianggap berhasil sebelum port physics dan replay mendukung perilakunya.

- Gameplay mengirim aktivasi berotorisasi dengan ID unik, jenis, parameter
  tervalidasi dan batas waktu atau kondisi selesai yang dipin pada ruleset.
- Physics melaporkan dukungan sebelum aktivasi mengonsumsi charge. Jenis atau
  parameter yang belum didukung ditolak secara eksplisit, tanpa mengubah world.
- Magnet memerlukan definisi target, arah dan batas gaya serta interaksi dengan
  kontak; special block memerlukan definisi geometri, collider, identitas dan
  pencatatan generator/replay; modifier stabilitas memerlukan definisi properti
  fisik, batas nilai, dan cara memulihkannya. Angka dan perilaku tersebut belum
  diputuskan; jangan mengubahnya menjadi implementasi diam-diam.
- Setiap perubahan physics terjadi pada fixed tick milik gameplay. Aktivasi,
  parameter, tick mulai dan berakhir, pemakaian satu penempatan, serta state
  yang diperlukan untuk checkpoint harus dapat direkam dan dipulihkan. Stop,
  expiry, retry dan reset harus idempoten dan tidak mengubah verified best.
- Efek yang berjalan setelah reconnect harus diselaraskan dengan catatan sesi
  yang otoritatif. Timestamp dinding saja tidak mewakili waktu permainan saat
  pause atau aplikasi tertutup; bila checkpoint tidak dapat dipastikan, jangan
  melanjutkan sesi sebagai terverifikasi.

Acceptance memerlukan tes fake dan Matter untuk batas parameter, kontak,
penolakan, pengulangan, pemulihan, replay dan determinisme dalam toleransi yang
disepakati, lalu playtest bersama. Ini bukan jaminan determinisme lintas perangkat.
