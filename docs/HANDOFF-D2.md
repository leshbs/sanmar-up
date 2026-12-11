# Handoff — Developer 2: Gameplay Rules, Tower & Camera

Dokumen ini merangkum pekerjaan D2 supaya D1/D3/D4/D5 tidak menebak-nebak.
Sumber kebenaran tetap
[`KONTRAK-KERJA-DAN-INTEGRASI.md`](../KONTRAK-KERJA-DAN-INTEGRASI.md) dan
[`SANMAR UP PRD.md`](../SANMAR UP PRD.md); kalau dokumen ini berbeda dengan
kontrak, kontrak menang.

## Status ringkas

| Area | Status |
| --- | --- |
| Kontrak `PhysicsPort` + `GameplayPort` di `shared/src/gameplay.ts` | selesai |
| `GameRules` (validitas, tinggi, collapse, batas efek) | selesai |
| `Tower` (struktur valid, tinggi, snapshot input) | selesai |
| `ScoreSystem` (current vs local best vs verified best) | selesai |
| `BlockGenerator` (seed, seven-bag, preview, state) | selesai |
| `CameraManager` (follow vertikal, dead zone, culling render) | selesai |
| `ChunkManager` (index, bounds, active chunk, snapshot) | selesai |
| `GameplayEngine` (state machine, tick, rebuild, efek) | selesai |
| `FakePhysicsPort` (deterministik, kontak, landing, collapse) | selesai |
| Fixture snapshot/generator/effect untuk D3/D4/D5 | selesai |
| Adapter Matter.js milik D1 | **belum** — menunggu kode D1 masuk `main` |
| Kalibrasi angka fisika/efek dengan D1/D5 | **terbuka** — lihat bagian akhir |

Yang berjalan hari ini: seluruh aturan D2 dapat diuji tanpa Matter.js/Phaser
memakai `FakePhysicsPort`. Build, typecheck, dan 64 tes client lulus; 71 tes
server tetap lulus.

## File map

```text
shared/src/gameplay.ts                  kontrak D1-D2-D3 + SHAPE_CELLS
shared/fixtures/tower-snapshot.example.json
shared/fixtures/tower-snapshot.rebuild.json
shared/fixtures/gameplay-view.example.json
shared/fixtures/authorized-effect-gravity.example.json
shared/fixtures/block-generator.seed-sanmar-up.json

client/src/game/rules/GameRules.ts      aturan murni + config
client/src/game/entities/Tower.ts       struktur & tinggi
client/src/game/systems/ScoreSystem.ts  current/local/verified
client/src/game/systems/BlockGenerator.ts
client/src/game/systems/ChunkManager.ts
client/src/game/camera/CameraManager.ts
client/src/game/GameplayEngine.ts       facade `GameplayPort`
client/src/game/testing/FakePhysicsPort.ts
client/test/*.test.ts                   64 tes
```

## Satuan dan konfigurasi

`worldPx` adalah piksel dunia (Y ke bawah). Tinggi virtual selalu:

```text
heightM = clamp((foundationTopY - highestValidTopY) / worldPxPerMeter, 0, maxHeightM)
```

Default mengikuti `STANDARD_RULESET` (`chunkHeightM=100`, `worldPxPerMeter=50`,
`cellSizeWorldPx=40`, `maxHeightM=100000`, `maxBlocksPerTower=20000`).
Board/foundation default D2: `boardLeftWorldPx=0`, `boardRightWorldPx=400`,
`foundationTopY=600`. Ini **tuning awal**, bukan angka final; D1 dan D2 harus
menyepakati board, foundation, dan collider bounds sebelum P0 diterima.

Parameter perilaku di `DEFAULT_GAME_RULES_CONFIG`:

| Parameter | Default | Catatan |
| --- | --- | --- |
| `fixedStepMs` | `1000/60` | D2 pemilik tick; D1 hanya `step()` |
| `maxCatchUpSteps` | `5` | frame panjang tidak mengejar tanpa batas |
| `settleTimeoutMs` | `3000` | lewat batas → `rebuilding`, bukan skor diam-diam |
| `postSettleDelayMs` | `120` | jeda sebelum spawn berikutnya |
| `settleLinearSpeedThreshold` | `4` | px/detik |
| `settleAngularSpeedThreshold` | `5` | derajat/detik |
| `collapseDropM` | `1.5` | penurunan tinggi yang dianggap collapse |
| `spawnClearanceWorldPx` | `120` | ruang di atas tower untuk spawn |
| `effect.stacking` | `replace` | per `kind` |

## Keputusan aturan

1. **Struktur valid** = block berfase `settled`, stabil (ambang kecepatan),
   berada di dalam board, dan **terhubung ke `foundation`** lewat graf kontak.
   Block yang hanya dekat tower tidak menambah tinggi. BFS dimulai dari node
   `foundation`; edge ke block yang tidak ada diabaikan.
2. **Tinggi** memakai `topYWorldPx` collider block valid paling atas, bukan
   pusat block dan bukan active block.
3. **Current height boleh turun** saat collapse; `localPersonalBestM` dan
   `verifiedPersonalBestM` tidak ikut turun. Verified best hanya berubah lewat
   `setVerifiedPersonalBestM()` dari server.
4. **Collapse** terjadi jika tinggi turun ≥ `collapseDropM`, atau struktur
   sebelumnya positif lalu menjadi 0. D2 pindah ke `rebuilding` dan tidak
   mencatat skor untuk penurunan itu.
5. **Rebuild** menghapus block lepas + active block. Kalau masih ada struktur
   valid, struktur itu dipertahankan dan block baru di-spawn di atasnya. Kalau
   tidak ada struktur valid, physics di-reset dan tinggi di-nol-kan; personal
   best tetap.
6. **Timeout settling** mengembalikan `SETTLE_TIMEOUT` dan state `rebuilding`,
   supaya D3 bisa menampilkan kegagalan. Collapse memakai `COLLAPSE`.
7. **Satu active block**: `moveTo/rotate/drop` hanya valid saat state `aiming`.
   Perintah ganda atau state salah mengembalikan `{ ok: false, reason:
   'INVALID_STATE' }`. Balok berikutnya baru muncul setelah settling + jeda.

## Generator (seed, seven-bag, test vector)

- PRNG: **mulberry32**; seed string di-hash dengan **FNV-1a** 32-bit atas
  UTF-16 code unit. Implementasi tidak memakai `Math.random`.
- Urutan: seven-bag berisi tujuh bentuk, di-shuffle dengan Fisher–Yates
  (indeks dari PRNG). Antar-bag tidak boleh mengulang bentuk terakhir; kalau
  bentuk pertama sama dengan bentuk terakhir bag sebelumnya, elemen itu ditukar
  dengan elemen berbeda pertama di bag baru.
- `peek()`/`peekMany()` tidak mengonsumsi. `getState()`/`fromState()` untuk
  replay; `reset(seed)` mengulang urutan.
- Mode `weighted` tersedia untuk event/varian, tetapi default tetap seven-bag.

Test vector terpin (`seed = "sanmar-up"`, 14 draw pertama):

```text
I T Z J S L O | S J I T Z O L
```

Fixture: `shared/fixtures/block-generator.seed-sanmar-up.json`.
Nilai ini **dipin di kode dan tes**; perubahan algoritme wajib lewat PR kontrak
dan menambah test vector baru, karena replay/verifikasi D4 bergantung padanya.

## Kamera dan culling

- Kamera mengikuti **peak tower saat ini**, bukan personal best. Ruang di atas
  peak = `shoulderSpaceWorldPx` (default 200).
- Viewport default 900 px; follow smoothing 250 ms, dead zone 16 px, kecepatan
  maksimum 3000 px/detik. `followSmoothingMs = 0` berarti snap.
- `getVisibleBlocks()` hanya memfilter **render**. API ini tidak pernah
  memanggil `removeBlocks`; body penopang tetap ada di physics.
- Saat tidak ada struktur, kamera kembali ke foundation (bukan ke best).

## Chunk dan snapshot

- Index mengikuti fungsi bersama `chunkIndexForHeight`: tinggi 0 → `null`;
  tinggi positif → `max(0, ceil(height / chunkHeightM) - 1)`. Tepat 100 m masih
  chunk 0.
- `buildActiveChunk` hanya memasukkan block valid yang collider-nya beririsan
  dengan interval chunk aktif; satu block lintas batas muncul sekali.
- `TowerSnapshotInput.totalBlockCount` = jumlah block valid seluruh tower,
  bukan panjang array chunk. Array dibatasi `LIMITS.maxSnapshotBlocks` (200).
- Koordinat snapshot: `xWorldPx` dan `yFromChunkBottomWorldPx` adalah posisi
  **anchor/center** block; Y positif ke atas dari dasar chunk. `rotationDeg`
  dinormalisasi ke `[0, 360)`.
- `clientRevision` naik setiap tinggi berubah dan setiap reset/rebuild.
  `GameplayEngine.getSnapshotInput()` adalah satu-satunya jalur yang perlu
  dipakai D4.
- Transisi `getTransition()`: `up`, `down`, `rebuilding`, `none`. Tinggi 0 → 0
  adalah `none`; tinggi positif → 0 adalah `rebuilding`.

## Efek terotorisasi

`AuthorizedEffect` menerima dua bentuk:

```ts
{ effectId, kind, parameters: { magnitude }, durationMs, expiresAt }
// atau DTO D5:
{ effectId, kind, magnitude, durationMs, expiresAt, startsAt? }
```

- Durasi di-clamp ke `effect.minDurationMs`/`maxDurationMs` dan tidak boleh
  melewati `expiresAt` server.
- `effectId` yang sudah pernah diterapkan → `ALREADY_APPLIED`. Expired →
  `EXPIRED`. Kind tak dikenal → `UNSUPPORTED`.
- Stacking per `kind`: `replace` (default), `ignore`, atau `stack` dengan
  `maxActivePerKind`/`maxActiveEffects`. Efek tertua dibuang lebih dulu.
- Shield menyerap satu challenge kind (`knockback`/`wobble`/`gravity`/
  `stability`) lalu habis; challenge itu tidak diterapkan.
- Efek **tidak pernah** menulis `localPersonalBestM` atau
  `verifiedPersonalBestM`.
- Mapping sementara:
  - `gravity` (challenge) menaikkan gravitasi (`1 + 0.5 × magnitude`);
    event/power-up dapat mengoverride lewat `parameters.gravityMultiplier`.
  - `stability` (challenge) menurunkan stabilitas (`max(0.2, 1 - 0.5 ×
    magnitude)`); `stabilizer`/`anchor` menaikkannya (`1 + magnitude`).
  - `knockback`/`wobble` memberi impuls ke maksimal 3 block valid teratas.
  - `slow_motion` memperlambat tick D2; `preview` diterima sebagai no-op state.
  - `magnet` belum didukung karena `PhysicsPort` belum punya operasi tarik;
    perlu kontrak D1/D5 bila fitur diaktifkan.

Angka efek ini **proposal awal**; D2 + D5 harus mengalibrasi sebelum P2.

## Cara menjalankan

```powershell
npm install
npm run build -w @sanmar/shared
npm run typecheck
npm run typecheck:test -w @sanmar/client
npm test -w @sanmar/client
npm test -w @sanmar/server
```

Hasil verifikasi lokal (Windows, Node 22.24.0): `typecheck` root lulus,
`build -w @sanmar/client` lulus, 64/64 tes client lulus, 71/71 tes server lulus.

## Integrasi untuk D1/D3/D4/D5

- **D1:** implementasikan `PhysicsPort` (nama method persis) dan pastikan
  `getContactEdges()` memakai id `'foundation'`. Jangan membuat tick sendiri
  saat dipakai `GameplayEngine`; D2 memanggil `step(fixedStepMs)`.
  `SHAPE_CELLS` di `shared/src/gameplay.ts` adalah sumber geometri bersama.
- **D3:** pakai `GameplayEngine` lewat `GameplayPort`; panggil `tick(deltaMs)`
  dari scene, jangan menjalankan Matter lagi. `subscribe()` mengirim state
  terbaru dan mengembalikan fungsi unsubscribe. Gunakan
  `shared/fixtures/gameplay-view.example.json` untuk HUD.
- **D4:** validasi `TowerSnapshotInput` dengan fungsi `validateActiveChunk`;
  `clientRevision` boleh naik saat tinggi berubah/turun/rebuild. Snapshot bukan
  bukti skor.
- **D5:** map `ChallengeEffectDto` → `AuthorizedEffect` (field `magnitude`
  sudah diterima). Terapkan ack idempoten; D2 menyimpan `effectId` yang sudah
  dipakai selama sesi. Jangan mengharapkan D2 mengubah best/verified score.

## Batasan dan keputusan terbuka

- Adapter Matter.js D1 belum ada di `main`; integrasi D1+D2 baru diuji lewat
  `FakePhysicsPort`.
- Angka board/foundation/cell default masih tuning D1.
- `getShapeRotatedSizeCells()` memakai AABB dari bounding box asli untuk sudut
  non-90°; cukup untuk culling/snapshot, bukan collider presisi.
- `magnet`, `special_block`, `precision_drop` belum dipetakan ke gameplay.
- Threshold collapse, durasi settling, dan besaran efek perlu playtest bersama
  D1/D5.
- D3 belum memiliki `FakeGameplayPort`; fixture view tersedia, implementasi
  fake milik D3.
