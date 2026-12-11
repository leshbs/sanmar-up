# PostgreSQL test databases

Dua opsi pengujian tersedia. Jangan commit kredensial: `.env`, `.env.*`, dan
`server/.env` sudah di-gitignore.

| Opsi | Bisa diakses mesin/AI lain? | Catatan |
| --- | --- | --- |
| **Cloud (Neon)** | ✅ | Ephemeral 72 jam, bisa di-claim; lihat [`CLOUD-DB.md`](CLOUD-DB.md) |
| **Lokal** | ❌ hanya `127.0.0.1` | Per mesin; cocok untuk tes cepat |

`server/.env` di mesin ini saat ini diarahkan ke database **cloud**. Database
lokal tetap tersedia sebagai cadangan.

## Cloud (disarankan untuk kolaborasi)

Cloud PostgreSQL dibuat dengan Neon New: PostgreSQL 17.12, tanpa akun, ephemeral
72 jam (dibuat 2026-12-11, kedaluwarsa 2026-12-14 15:00 UTC). Database:
`neondb`, user `neondb_owner`, wajib SSL.

Connection string lengkap **tidak ada di repo/chat**. Di mesin ini tersimpan di
file git-ignored:

- `C:\Users\Matthew\AppData\Local\Temp\opencode\sanmar-pg\cloud-credentials.txt`
- `.env.cloud` (root repo)

Kirim ke anggota tim lewat DM/file, bukan ke grup. Detail lengkap, cara claim
agar permanen, dan batasan ada di [`CLOUD-DB.md`](CLOUD-DB.md).

```powershell
$env:STORE = 'prisma'
npm run prisma:deploy
npm run prisma:seed
npm run test:integration
npm run dev
```

## Lokal

Local test instance untuk backend integration checks; bukan produksi dan hanya
listen di `127.0.0.1:55432`. Instalasi lokal berbeda per mesin: satu anggota tim
memakai PostgreSQL 19.0 via Scoop, sedangkan mesin ini memakai cluster portable
PostgreSQL 16.16. Target kompatibilitas CI/produksi tetap PostgreSQL 16 dan
harus diverifikasi sebelum rilis.

Pengaturan koneksi disimpan di `.env.pgtest` (git-ignored); jangan menyalin
kredensial ke chat, log, atau file yang di-commit. Database `sanmar_test`
dimiliki login khusus `sanmar_app`. Cluster awal installer terpisah dari
database aplikasi ini.

### Reproduce

Di PowerShell, muat URL tanpa mencetaknya, lalu jalankan deploy, seed, dan tes
integrasi:

```powershell
$line = Get-Content .env.pgtest | Where-Object { $_ -like 'DATABASE_URL=*' } | Select-Object -First 1
$env:DATABASE_URL = $line.Substring('DATABASE_URL='.Length)
$env:STORE = 'prisma'
npm run prisma:deploy
npm run prisma:seed
npm run test:integration
```

Perintah migrasi repeatable; Prisma melaporkan migrasi yang sudah ada sebagai
applied. Seed memakai upsert untuk user demo dan `createMany(skipDuplicates)`
untuk bank quiz. Tes integrasi membuat record dengan suffix unik dan tidak
membersihkannya, jadi database ini menumpuk record tes.

### Cluster portable (mesin ini)

```powershell
npm run pg:start
npm run pg:status
npm run pg:stop
```

Cluster berada di
`C:\Users\Matthew\AppData\Local\Temp\opencode\sanmar-pg` (di luar repo).
Override dengan environment variable `SANMAR_PGTEST_ROOT` bila dipindah.
Kredensial lokal ada di `credentials.txt` pada folder yang sama.

### Verifikasi 2026-12-11

- `prisma migrate deploy`: `20260101000000_init` dan
  `20260102000000_competitive` berhasil diterapkan ke database baru.
- `prisma:seed`: dua user demo + 32 pertanyaan quiz.
- `npm run test:integration`: 2 passed, 0 failed, 0 skipped (PostgreSQL).
- `npm test`: 72 passed (D4 + D5).
- Smoke test end-to-end dengan `STORE=prisma`: lulus.

### Rollback dan batasan

Tidak ada down migration. Untuk membuang database tes ini dan membangun ulang,
connect sebagai administrator cluster lokal, drop hanya `sanmar_test`, buat
ulang dengan owner `sanmar_app`, lalu jalankan perintah di atas. Jangan pernah
memakai prosedur itu pada data produksi. Untuk deployment nyata, gunakan
backup/restore; migrasi forward tidak membuktikan keamanan rollback.

Verifikasi di atas membuktikan adapter Prisma terhadap PostgreSQL pada mesin
ini. Belum membuktikan kompatibilitas semua versi PostgreSQL, idempotensi
multi-proses, beban produksi, disaster recovery, atau replay verifikasi skor.
