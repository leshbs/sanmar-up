# Pemeriksaan integrasi gameplay D2

Status ini adalah hasil pemeriksaan kode dan tes otomatis, bukan persetujuan
bersama D1/D3/D4/D5 atau hasil playtest.

## P0: Matter dan gameplay

`D2Adapter` memakai `MatterPhysicsPort` dan `GameplayEngine` sebagai pemilik
tick. Konfigurasi yang digunakan UI saat ini: board 0–400 px, foundation di
Y=570 px, sel 40 px, 50 px/m. Default settling: langkah 1/60 detik, kecepatan
linear 4 px/detik, angular 5 derajat/detik, stabil 450 ms, jeda 120 ms,
timeout 3000 ms; penurunan 1,5 m atau kehilangan seluruh struktur dianggap
collapse. Nilai ini adalah baseline yang disepakati dan masih perlu dikalibrasi bersama D1/D2/D3.

Tes Matter memeriksa collider, kontak, pendaratan, timeout, collapse, rebuild,
kamera kembali ke foundation, serta best lokal dan verified yang tidak turun.
Tes ini bukan sesi visual lengkap bersama D2/D3 dan tidak membuktikan
determinisme lintas perangkat.

## P1: sesi online

Dashboard membuat sesi dan menyediakan operasi idempoten untuk action dan
snapshot, tetapi gameplay masih membuat seed acak lokal dan tidak mengirim
action atau snapshot ke sesi tersebut. Metadata sesi aktif juga tidak memuat
seed atau state fisika. Karena itu jangan menganggap sesi dapat dipulihkan
setelah crash. Perlu kontrak replay, persistensi antrean dan state, urutan
action/tick, retry idempoten, serta pengujian transisi chunk naik/turun/kosong
terhadap server. Snapshot hanya tampilan, bukan state fisika untuk pemulihan
atau bukti skor.

## P2: efek dan event

- Matter menyediakan gravitasi dan impuls; `stability`, `stabilizer`, dan
  `anchor` ditolak karena port belum menyediakan modifier stabilitas.
- `slow_motion`, `shield`, dan `preview` dikelola gameplay; `preview` saat ini
  hanya state tanpa perubahan tampilan. `magnet`, `special_block`, dan
  `precision_drop` belum didukung.
- Default durasi 3–8 detik dibatasi expiry server; default stacking `replace`
  per keluarga. Opsi `stack` belum layak dianggap aman: cleanup bertumpuk
  menyimpan nilai sebelumnya sehingga urutan expiry dapat memulihkan nilai
  yang sudah kedaluwarsa. Deduplikasi effect ID hanya berlaku selama instance
  sesi hidup; belum ada pemulihan crash/ack atomik. Kalibrasi, stacking dan
  kebijakan pemulihan memerlukan keputusan D1/D5.
- Efek tidak berwenang mengubah verified best. Event gameplay dan pemisahan
  ruleset/leaderboard belum diintegrasikan atau disepakati dengan D4/D5.
