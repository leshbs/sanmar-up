# Cloud PostgreSQL test database

Database cloud untuk pengujian bersama. Dibuat dengan **Neon New**
(`neon.new`) — tidak perlu akun, tetapi **ephemeral 72 jam** kecuali di-claim.

> **Password/kredensial tidak disimpan di repo dan tidak ditulis di chat.**
> Connection string lengkap ada di file lokal yang di-gitignore:
> - `C:\Users\Matthew\AppData\Local\Temp\opencode\sanmar-pg\cloud-credentials.txt`
> - `.env.cloud` di root repo (git-ignored)
>
> Kirim isi file itu ke Lesharo secara **pribadi**, bukan ke grup.

## Detail

| Item | Nilai |
| --- | --- |
| Provider | Neon New (PostgreSQL 17.12) |
| Host | `ep-wispy-recipe-bddyf1vq.c-8.us-east-2.aws.neon.tech` |
| Database | `neondb` |
| User | `neondb_owner` |
| SSL | wajib (`sslmode=require`) |
| Dibuat | 2026-12-11 15:00 UTC |
| Kedaluwarsa | **2026-12-14 15:00 UTC** (72 jam) |
| Status | `UNCLAIMED` |

`server/.env` sudah diarahkan ke database cloud ini (git-ignored), jadi Prisma
CLI dan backend mode `STORE=prisma` langsung memakainya.

## Cara memakai

```powershell
# Prisma CLI (server/.env sudah berisi DATABASE_URL cloud)
npm run prisma:deploy
npm run prisma:seed

# Backend dengan database cloud
$env:STORE = 'prisma'
npm run dev

# Tes integrasi terhadap cloud
npm run test:integration
```

Akun seed: `matthew@example.com` dan `lesharo@example.com` (password seed ada di
`server/prisma/seed.ts`, hanya untuk demo).

## Akses dari mesin lain / AI lain

Gunakan connection string dari `cloud-credentials.txt` (bagian `direct_url`) di
environment mereka:

```powershell
$env:DATABASE_URL = '<direct_url dari file kredensial>'
$env:STORE = 'prisma'
```

Jangan menaruh connection string di chat grup, issue, PR, atau file yang
di-commit.

## Kalau mau permanen

Database ini bisa di-claim ke akun Neon gratis sebelum kedaluwarsa. Buka
`claim_url` yang ada di `cloud-credentials.txt` di browser, lalu login/daftar
Neon. Setelah di-claim, database tidak lagi ephemeral.

Perlakukan `claim_url` sebagai rahasia: siapa pun yang membukanya bisa mengambil
alih database.

## Bukti verifikasi

- Migrasi `20260101000000_init` diterapkan ke cloud.
- Seed berhasil (`matthew`, `lesharo`).
- `npm run test:integration` lulus terhadap cloud.
- Smoke test end-to-end dengan `STORE=prisma` lulus (health → register → login →
  session → actions → skor verified → leaderboard → profil).

## Batasan

- Ini database pengujian, bukan produksi; jangan simpan data sensitif.
- Tanpa claim, data hilang setelah 72 jam.
- Neon New sedang diganti “Claimable Neon”; API-nya bisa berubah. Kalau sudah
  di-claim, gunakan connection string dari dashboard Neon.
- Database lokal (`docs/DB-TESTING.md`) tetap tersedia sebagai cadangan.
