# PRODUCT REQUIREMENTS DOCUMENT (PRD)

# SANMAR UP!

**Arah MVP terbaru:** [Keputusan produk dan integrasi — tiga nyawa dan quiz](docs/KEPUTUSAN-PRODUK.md#arah-mvp-terbaru--tiga-nyawa-dan-quiz) menjadi acuan bila uraian awal di bawah berbeda. Power-up, ketapel dan view menara pemain lain ditunda dari MVP. Status implementasi dan keputusan yang masih terbuka tetap harus diperiksa.

**Build Higher. Think Smarter. Compete Globally.**

| Informasi | Detail |
| --- | --- |
| Produk | SANMAR UP! |
| Dokumen | Product Requirements Document |
| Versi | 1.0 – Initial Product Specification |
| Platform | Mobile Web / Progressive Web App |
| Orientasi | Portrait |
| Genre | Competitive Physics-Based Stacking Puzzle |
| Teknologi utama | TypeScript, Phaser 3, Matter.js |
| Backend | Node.js, PostgreSQL, Redis |
| Status | Product Design & Pre-Development |

---

# 1. PRODUCT OVERVIEW

## 1.1. Latar Belakang

SANMAR UP! merupakan game puzzle kompetitif berbasis fisika yang menggabungkan mekanisme permainan stacking block, physics-based dropping, dan interaksi kompetitif antarpemain.

Pemain membangun menara setinggi mungkin dengan menjatuhkan berbagai bentuk balok ke atas struktur yang terus berkembang. Pemain harus mempertimbangkan posisi, orientasi, momentum, keseimbangan, dan stabilitas bangunan sebelum menjatuhkan balok berikutnya.

Berbeda dari game stacking tradisional yang berakhir ketika pemain gagal mempertahankan struktur, SANMAR UP! dirancang dengan sistem pembangunan berkelanjutan. Pemain dapat membangun kembali setelah mengalami collapse.

Selain pengalaman single-player, SANMAR UP! memiliki sistem kompetisi global, leaderboard berbasis waktu, power-up, event, dan fitur asynchronous player interaction melalui quiz-based slingshot.

## 1.2. Product Vision

Menjadi game stacking puzzle kompetitif yang menggabungkan keterampilan spasial, pemikiran strategis, dan interaksi sosial dalam pengalaman permainan yang sederhana, mudah diakses, tetapi memiliki kedalaman kompetitif.

## 1.3. Core Gameplay Loop

1. Pemain menerima balok baru.
2. Pemain mengatur posisi horizontal balok.
3. Pemain memutar balok sesuai kebutuhan.
4. Pemain menjatuhkan balok.
5. Physics engine menghitung pergerakan dan tumbukan.
6. Pemain mengembangkan struktur menara.
7. Sistem menghitung tinggi menara.
8. Rekor pemain diperbarui jika mencapai ketinggian baru.
9. Pemain melanjutkan pembangunan, menggunakan power-up, atau berpartisipasi dalam kompetisi.

## 1.4. Core Game Pillars

**1. Physics-Based Building**

Keberhasilan pemain bergantung pada pemahaman bentuk, posisi, keseimbangan, dan interaksi fisika.

**2. Continuous Progression**

Collapse bukan akhir permanen permainan. Pemain dapat membangun kembali.

**3. Competitive Height Challenge**

Pemain bersaing berdasarkan ketinggian menara dalam periode kompetisi tertentu.

**4. Strategic Interaction**

Pemain dapat berinteraksi dengan kompetitor melalui sistem challenge dan power-up.

**5. Accessible but Skill-Based**

Kontrol sederhana, tetapi penguasaan permainan memerlukan strategi dan ketelitian.

---

# 2. TARGET PLATFORM & AUDIENCE

## 2.1. Platform

Platform utama adalah mobile web dengan dukungan Progressive Web App.

Target perangkat:

- Smartphone Android.
- Smartphone iOS.
- Tablet.
- Desktop browser sebagai platform pendukung.

## 2.2. Display Requirements

- Orientasi portrait sebagai orientasi utama.
- Responsive layout.
- Touch input sebagai kontrol utama.
- Mouse dan keyboard sebagai kontrol alternatif.
- Mendukung berbagai ukuran layar.
- Antarmuka harus tetap terbaca pada layar smartphone berukuran kecil.

## 2.3. Target Audience

Pemain yang menyukai:

- Puzzle dan spatial reasoning.
- Physics-based games.
- Casual competitive games.
- Leaderboard dan kompetisi global.
- Permainan dengan progres yang dapat diulang.

---

# 3. GAMEPLAY SYSTEM

## 3.1. Game Board

Game board merupakan area vertikal tempat pemain membangun menara.

Komponen utama:

- Building area.
- Foundation.
- Active block.
- Next block preview.
- Height indicator.
- Camera viewport.
- Control interface.

### Foundation

Foundation merupakan dasar awal pembangunan.

Persyaratan:

- Memiliki ukuran dan posisi yang konsisten.
- Tidak bergerak akibat tumbukan.
- Menjadi referensi pengukuran tinggi.
- Tidak dapat dihancurkan oleh interaksi kompetitif.

### Building Area

Area pembangunan memiliki batas horizontal.

Balok yang keluar dari batas permainan tidak boleh menciptakan skor tinggi yang tidak valid.

Objek yang berada di luar area permainan harus ditangani oleh physics manager dan score validation system.

## 3.2. Block System

Game menggunakan tujuh bentuk dasar tetromino.

| Nama | Bentuk | Karakteristik |
| --- | --- | --- |
| I | Garis lurus | Panjang dan relatif sulit diseimbangkan |
| O | Persegi | Stabil dan mudah ditempatkan |
| T | Bentuk T | Memiliki distribusi massa yang tidak simetris |
| L | Bentuk L | Memiliki titik tumpu yang bervariasi |
| J | L terbalik | Alternatif bentuk L |
| S | Zigzag | Membutuhkan penempatan yang cermat |
| Z | Zigzag terbalik | Membutuhkan penempatan yang cermat |

Setiap balok memiliki atribut:

- Block ID.
- Shape type.
- Position X dan Y.
- Rotation.
- Mass.
- Density.
- Friction.
- Restitution.
- Rotational inertia.

Nilai fisika setiap bentuk harus dikalibrasi agar permainan terasa konsisten dan adil.

### Block Generation

Sistem menghasilkan balok tanpa batas selama sesi permainan berlangsung.

Rekomendasi:

- Menggunakan weighted random atau bag-based random generation.
- Menghindari kemunculan bentuk yang sama secara berlebihan.
- Menampilkan balok berikutnya melalui preview.
- Menggunakan seed untuk membantu reproducibility dan pemeriksaan hasil permainan.

Distribusi bentuk tidak boleh memberikan keuntungan signifikan kepada pemain tertentu.

## 3.3. Block Rotation

**Ketentuan final: rotasi 90° per input.**

Setiap input rotasi mengubah orientasi balok sebesar 90° searah jarum jam.

| Input | Orientasi |
| --- | --- |
| Awal | 0° |
| Rotasi pertama | 90° |
| Rotasi kedua | 180° |
| Rotasi ketiga | 270° |
| Rotasi keempat | 360° / 0° |

Persyaratan:

- Rotasi dilakukan terhadap pusat geometris atau pusat massa yang ditentukan secara konsisten.
- Collision geometry harus mengikuti rotasi visual.
- Rotasi tidak boleh membuat sprite dan collider berbeda orientasi.
- Rotasi hanya tersedia sebelum balok dilepaskan, kecuali jika kelak ditambahkan mekanisme khusus.
- Sistem harus menangani kemungkinan overlap dengan balok lain setelah rotasi.

Untuk menghindari rotasi yang menyebabkan objek menembus struktur, sistem dapat menggunakan rotation validation atau collision-aware rotation.

## 3.4. Block Movement

Pemain dapat mengatur posisi horizontal balok sebelum menjatuhkannya.

Kontrol:

- Drag atau swipe horizontal.
- Tombol arah kiri dan kanan sebagai alternatif.
- Drop button untuk menjatuhkan balok.

Persyaratan:

- Pergerakan memiliki batas horizontal.
- Input harus responsif.
- Tidak boleh terjadi input ganda yang tidak disengaja.
- Pemain dapat melihat posisi balok sebelum dijatuhkan.

## 3.5. Block Dropping

Ketika pemain menekan tombol drop:

1. Input pergerakan dan rotasi dikunci.
2. Balok dilepaskan.
3. Physics engine menghitung gravitasi, momentum, dan tumbukan.
4. Balok berinteraksi dengan struktur.
5. Sistem menunggu kondisi yang sesuai sebelum mengaktifkan balok berikutnya.

Sistem perlu memiliki definisi stabilisasi agar pemain tidak dapat menjatuhkan balok baru ketika simulasi masih berada dalam kondisi yang belum selesai.

---

# 4. PHYSICS ENGINE

## 4.1. Physics Framework

Menggunakan Matter.js sebagai 2D rigid-body physics engine.

Integrasi dilakukan melalui Phaser 3.

## 4.2. Physics Properties

Setiap balok memiliki:

- Mass.
- Friction.
- Static friction behavior.
- Restitution.
- Density.
- Angular velocity.
- Rotational inertia.

Parameter awal harus ditentukan melalui pengujian, bukan langsung dianggap sebagai nilai final.

## 4.3. Gravity

Semua balok dipengaruhi gravitasi yang mengarah ke bawah.

Gravitasi dapat berubah hanya ketika terdapat power-up atau event yang memang mengubah aturan permainan.

Perubahan gravitasi harus memiliki durasi dan aturan yang jelas.

## 4.4. Collision Detection

Sistem mendeteksi:

- Collision antarbalok.
- Collision dengan foundation.
- Collision dengan batas area.
- Collision dengan objek khusus.

Collision geometry harus sesuai dengan bentuk visual.

## 4.5. Simulation Consistency

Untuk mengurangi perbedaan simulasi antarperangkat:

- Gunakan fixed timestep.
- Pisahkan physics update dari rendering update.
- Batasi jumlah iterasi simulasi sesuai kemampuan perangkat.
- Gunakan toleransi stabilisasi.
- Hindari ketergantungan pada frame rate perangkat.

## 4.6. Physics and Rendering Separation

Rendering dan physics merupakan dua sistem berbeda.

Objek yang tidak terlihat di layar dapat tidak dirender, tetapi tidak otomatis dihapus dari simulasi fisika.

Pemisahan ini penting karena balok yang berada jauh di bawah viewport masih dapat menjadi penopang struktur.

---

# 5. CAMERA & TOWER SYSTEM

## 5.1. Vertical Camera

Kamera mengikuti perkembangan tinggi menara.

Persyaratan:

- Kamera bergerak ke atas mengikuti puncak bangunan.
- Gerakan kamera halus.
- Pemain tetap memiliki ruang visual untuk menempatkan balok.
- Kamera tidak boleh bergerak terlalu cepat hingga mengganggu kontrol.
- Foundation dapat meninggalkan viewport tanpa dihapus dari data permainan.

## 5.2. Height Calculation

Tinggi menara dihitung berdasarkan jarak vertikal antara foundation dan titik tertinggi struktur yang memenuhi aturan validasi.

Formula dasar:

H = Y_foundation - Y_highest

Nilai koordinat harus dikonversi ke satuan tinggi virtual.

### Valid Height Rules

Sistem hanya menghitung objek yang:

- Berada dalam area permainan yang valid.
- Memiliki hubungan struktural yang relevan dengan menara.
- Tidak dianggap sebagai objek terpisah yang terlempar jauh.
- Tidak merupakan objek sementara yang tidak memenuhi aturan skor.

Penerapan aturan connectivity perlu mempertimbangkan bahwa balok yang bersentuhan secara fisik dapat menjadi bagian dari struktur, sedangkan objek yang terpisah tidak boleh menghasilkan skor.

## 5.3. Current Height vs Personal Best

Kedua nilai ini harus dipisahkan.

**Current Height**

- Menunjukkan tinggi bangunan saat ini.
- Dapat meningkat atau menurun.
- Dapat berubah setelah collapse.

**Personal Best**

- Menyimpan pencapaian tertinggi yang telah memenuhi validasi.
- Tidak berkurang ketika bangunan mengalami collapse.
- Menjadi salah satu sumber data untuk leaderboard.

## 5.4. Collapse System

Collapse terjadi ketika struktur kehilangan stabilitas dan mengalami keruntuhan.

Ketentuan:

- Pemain dapat melanjutkan pembangunan kembali.
- Personal best tetap tersimpan.
- Sistem mengukur ulang current height.
- Objek yang tidak lagi memenuhi aturan validasi tidak boleh menghasilkan skor palsu.

**Rekomendasi implementasi:** setelah collapse, sistem dapat mempertahankan struktur yang masih valid dan memungkinkan pemain melanjutkan pembangunan. Jika kondisi struktur tidak memungkinkan, pemain dapat memulai ulang sesi pembangunan.

Detail apakah seluruh struktur di-reset atau sebagian dipertahankan masih perlu ditentukan melalui prototype.

---

# 6. CHUNK SYSTEM & RENDERING

## 6.1. Purpose

Chunk system digunakan untuk mengelola bangunan yang memiliki tinggi sangat besar.

Tujuan:

- Mengurangi beban rendering.
- Membatasi data yang perlu dikirim kepada pemain lain.
- Mempermudah tampilan tower dalam leaderboard.
- Mendukung sistem slingshot.
- Mempertahankan performa pada perangkat mobile.

## 6.2. Vertical Chunk Architecture

Menara dibagi menjadi beberapa bagian vertikal.

Contoh:

| Chunk | Rentang tinggi |
| --- | --- |
| Chunk 0 | 0–100 m |
| Chunk 1 | 100–200 m |
| Chunk 2 | 200–300 m |
| Chunk 3 | 300–400 m |
| Chunk 4 | 400–500 m |

Angka tersebut hanya contoh konfigurasi awal. Ukuran chunk harus dapat diubah melalui konfigurasi game.

## 6.3. Own Tower Rendering

Untuk menara milik pemain sendiri:

- Seluruh struktur tetap tersimpan dalam game state.
- Objek dalam viewport dirender secara penuh.
- Objek di luar viewport dapat menggunakan viewport culling.
- Physics tetap mempertahankan hubungan antarobjek yang diperlukan.
- Chunking tidak boleh memutus interaksi fisika yang masih relevan.

## 6.4. Other Player Rendering

**Ketentuan final: Highest Chunk Only.**

Pemain hanya melihat chunk tertinggi dari tower milik pemain lain.

Contoh:

- Pemain A mencapai 150 meter.
- Pemain A berada pada Chunk 1.
- Pemain B melihat Chunk 1 milik Pemain A.
- Ketika Pemain A mencapai 230 meter, tampilan Pemain B otomatis berpindah ke Chunk 2.

Tidak ada kebutuhan untuk menampilkan seluruh struktur dari foundation hingga puncak.

### Highest Chunk Transition

Ketika pemain memasuki chunk baru:

1. Server memperbarui active chunk.
2. Snapshot chunk terbaru dibuat.
3. Klien yang melihat pemain tersebut menerima pembaruan.
4. Tampilan chunk lama diganti dengan chunk baru.
5. Tinggi total tetap ditampilkan sebagai informasi pendukung.

Transisi dapat menggunakan animasi sederhana agar perpindahan tidak terasa mendadak.

### Collapse Behavior

Rekomendasi:

- Active chunk mengikuti current height, bukan personal best.
- Jika collapse membuat bangunan turun ke chunk yang lebih rendah, active chunk diperbarui.
- Jika pemain belum memiliki struktur yang valid, tampilkan status rebuilding.
- Personal best tetap disimpan secara terpisah.

## 6.5. Slingshot Rendering

Ketika pemain memilih target slingshot:

- Sistem mengambil snapshot active chunk target.
- Hanya chunk tertinggi yang ditampilkan.
- Tidak ada physics simulation lokal untuk bangunan target.
- Preview menunjukkan area interaksi.
- Tinggi total target ditampilkan secara terpisah.

## 6.6. Snapshot Data Structure

```ts
interface TowerSnapshot {
  userId: string;

  totalHeight: number;
  totalBlockCount: number;

  activeChunk: {
    chunkIndex: number;
    startHeight: number;
    endHeight: number;

    blocks: {
      id: string;
      type: string;
      x: number;
      y: number;
      rotation: number;
    }[];
  };

  updatedAt: string;
}
```

Koordinat blok di dalam snapshot sebaiknya relatif terhadap origin chunk.

Leaderboard hanya membutuhkan data overview. Detail block geometry hanya dikirim ketika diperlukan untuk preview.

---

# 7. SCORING SYSTEM

## 7.1. Primary Score

Skor utama adalah tinggi menara yang berhasil dicapai.

Satuan yang ditampilkan kepada pemain adalah meter virtual.

## 7.2. Score Conditions

Skor hanya dapat dicatat jika:

- Sesi permainan valid.
- Struktur memenuhi aturan pengukuran.
- Tidak terdapat anomali yang menunjukkan hasil tidak masuk akal.
- Server menerima dan memverifikasi data sesi.

## 7.3. Score Record

Sistem menyimpan seluruh skor yang memenuhi syarat, bukan hanya skor tertinggi.

```ts
interface ScoreRecord {
  id: string;
  userId: string;
  sessionId: string;

  height: number;
  achievedAt: Date;

  verifiedAt: Date | null;

  verificationStatus:
    | "pending"
    | "verified"
    | "rejected";
}
```

Penyimpanan semua skor penting untuk mendukung leaderboard berbasis rolling window.

---

# 8. COMPETITIVE SYSTEM

## 8.1. Global Leaderboard

Leaderboard merupakan sistem peringkat global berdasarkan tinggi menara.

Informasi yang ditampilkan:

- Rank.
- Username.
- Avatar.
- Current competitive score.
- Total height.
- Active chunk.
- Status kompetisi.

Rekomendasi UI:

- Fokus pada Top 5.
- Tampilkan posisi pemain sendiri meskipun berada di luar Top 5.
- Berikan indikator perubahan peringkat.
- Gunakan pagination atau infinite scrolling untuk daftar lebih panjang.

## 8.2. Rolling Competition

Model kompetisi menggunakan rolling time window.

Rekomendasi implementasi awal adalah sliding 24-hour leaderboard.

Aturan:

- Pemain dapat bermain kapan saja.
- Setiap skor memiliki timestamp.
- Hanya skor valid dalam 24 jam terakhir yang masuk perhitungan.
- Setiap pemain hanya memiliki satu skor aktif dalam leaderboard, yaitu skor tertinggi yang masih valid.
- Ketika skor tertinggi kedaluwarsa, sistem memilih skor valid berikutnya.
- Jika tidak ada skor valid, pemain keluar dari leaderboard aktif.

Tie-breaker menggunakan timestamp pencapaian skor.

**Catatan:** sliding 24-hour merupakan konfigurasi awal yang direkomendasikan. Alternatif fixed global 24-hour cycle dapat dipertimbangkan jika kelak dibutuhkan kompetisi dengan waktu penutupan bersama.

## 8.3. Rewards

Reward diberikan berdasarkan pencapaian kompetitif.

Contoh:

- Block skins.
- Tower themes.
- Profile badges.
- Player titles.
- Event tokens.

Reward tidak boleh memberikan keunggulan fisika permanen.

## 8.4. Fair Competition

Sistem harus menghindari:

- Pay-to-win.
- Keuntungan kompetitif dari kosmetik.
- Manipulasi leaderboard.
- Pengurangan personal best akibat challenge.
- Penghitungan skor dari objek yang tidak valid.

---

# 9. QUIZ-BASED SLINGSHOT SYSTEM

## 9.1. Feature Overview

Slingshot merupakan fitur interaksi asynchronous antarpemain.

Pemain memilih target dari leaderboard, menjawab pertanyaan general knowledge, kemudian memperoleh kesempatan mengirim challenge kepada target.

Fitur ini dirancang sebagai interaksi permainan bergaya arcade, bukan simulasi senjata realistis.

## 9.2. User Flow

1. Pemain membuka leaderboard.
2. Pemain memilih target.
3. Sistem menampilkan active chunk target.
4. Pemain memulai challenge.
5. Sistem menampilkan pertanyaan.
6. Pemain menjawab pertanyaan.
7. Server memvalidasi jawaban.
8. Jika benar, challenge token diberikan.
9. Challenge dikirim kepada target.
10. Sistem mengirim notifikasi kepada target.
11. Klien target menerapkan efek permainan yang telah ditentukan server.

## 9.3. Quiz System

Kategori:

- Science.
- Geography.
- History.
- Mathematics.
- Technology.
- Culture.
- General Knowledge.

Format:

- Multiple choice.
- Empat pilihan jawaban.
- Satu jawaban benar.
- Batas waktu yang direkomendasikan: 15 detik.

Ketentuan:

- Jawaban divalidasi server.
- Jawaban benar tidak dikirim kepada klien sebelum pemain menjawab.
- Pertanyaan harus memiliki tingkat kesulitan yang seimbang.
- Pertanyaan tidak boleh berulang terlalu sering kepada pemain yang sama.

## 9.4. Challenge Effects

Efek challenge harus bersifat sementara.

Contoh:

- Knockback effect.
- Temporary wobble.
- Temporary gravity modifier.
- Temporary stability modifier.

Efek hanya memengaruhi kondisi permainan aktif.

Ketentuan:

- Tidak boleh menghapus personal best.
- Tidak boleh mengubah skor yang sudah diverifikasi.
- Tidak boleh memberikan efek permanen.
- Target tidak boleh kehilangan progres yang telah tercatat sebagai rekor.

## 9.5. Balancing Rules

Rekomendasi awal:

- Target memiliki cooldown perlindungan.
- Pemain memiliki batas challenge berhasil per 24 jam.
- Target offline menerima challenge melalui inbox.
- Challenge kedaluwarsa jika tidak dapat diterapkan dalam periode tertentu.
- Efek challenge tidak dapat ditumpuk secara tidak terbatas.
- Server memvalidasi semua challenge.

Angka cooldown dan batas penggunaan harus dikalibrasi melalui playtesting.

## 9.6. Asynchronous Architecture

Tidak diperlukan simulasi physics multiplayer secara real-time.

Alur:

- Pemain A mengirim challenge.
- Server memvalidasi challenge.
- Server menyimpan challenge event.
- Pemain B menerima notifikasi.
- Klien B mengambil challenge event.
- Klien B menerapkan efek sesuai konfigurasi server.

Dengan cara ini, pemain tidak harus online secara bersamaan.

---

# 10. POWER-UP SYSTEM

## 10.1. Purpose

Power-up memberikan variasi strategi dalam membangun menara.

Power-up tidak boleh menghilangkan inti permainan yang mengandalkan keterampilan pemain.

## 10.2. Power-up Categories

### Defensive

| Power-up | Fungsi |
| --- | --- |
| Shield | Melindungi tower dari efek challenge sementara |
| Stabilizer | Mengurangi pengaruh gangguan terhadap stabilitas |
| Anchor | Memberikan efek penahan sementara |

### Building Assistance

| Power-up | Fungsi |
| --- | --- |
| Magnet | Membantu menarik balok menuju area tertentu |
| Slow Motion | Memperlambat simulasi untuk sementara |
| Preview | Memberikan informasi tambahan mengenai penempatan balok |

### Event-exclusive

| Power-up | Fungsi |
| --- | --- |
| Special Block | Memberikan bentuk balok khusus |
| Gravity Modifier | Mengubah gravitasi sementara |
| Precision Drop | Membantu mengatur pelepasan balok |

## 10.3. Power-up Rules

Setiap power-up memiliki:

- Power-up ID.
- Description.
- Duration.
- Cooldown.
- Usage limit.
- Activation condition.
- Effect configuration.

Power-up harus memiliki batas penggunaan dan aturan yang jelas.

## 10.4. Power-up Acquisition

Power-up dapat diperoleh melalui:

- Event.
- Reward.
- Daily activities.
- Competitive milestones.

Hindari sistem yang membuat pemain harus membayar untuk memperoleh keunggulan kompetitif.

---

# 11. EVENT SYSTEM

## 11.1. Event Overview

Event memberikan variasi pengalaman permainan dan aktivitas kompetitif.

Event dapat memiliki:

- Tema visual.
- Durasi.
- Ruleset.
- Special block.
- Temporary modifier.
- Event leaderboard.
- Event rewards.

## 11.2. Event Types

**Cosmetic Event**

Mengubah tema visual tanpa mengubah fisika atau aturan skor.

**Gameplay Event**

Mengubah aturan permainan, seperti gravitasi atau distribusi blok.

**Competitive Event**

Memiliki leaderboard dan reward tersendiri.

## 11.3. Event Configuration

Event sebaiknya dikendalikan melalui konfigurasi server.

Dengan demikian, event baru dapat ditambahkan tanpa harus memperbarui seluruh aplikasi klien.

Event dengan modifier gameplay harus memiliki leaderboard atau ruleset terpisah agar hasilnya tidak dibandingkan secara tidak adil dengan permainan standar.

---

# 12. USER INTERFACE & USER EXPERIENCE

## 12.1. Visual Direction

Arah desain:

- Minimalist.
- Clean.
- Modern.
- Mudah dibaca.
- Fokus pada gameplay.
- Animasi sederhana dan responsif.

## 12.2. Main Menu

Komponen:

- Game logo.
- Play button.
- Leaderboard.
- Profile.
- Events.
- Inventory.
- Settings.

## 12.3. Gameplay HUD

Komponen:

- Current height.
- Personal best.
- Next block preview.
- Rotation button.
- Drop button.
- Horizontal movement controls.
- Power-up indicator.
- Pause button.

## 12.4. Leaderboard UI

Komponen:

- Top 5 players.
- Player rank.
- Username.
- Avatar.
- Height.
- Active chunk indicator.
- Challenge button.

## 12.5. Slingshot UI

Komponen:

- Target player profile.
- Target tower snapshot.
- Target height.
- Quiz interface.
- Challenge confirmation.
- Challenge status.

## 12.6. Feedback & Notifications

Notifikasi dibutuhkan untuk:

- New personal best.
- Rank changes.
- Challenge received.
- Challenge resolved.
- Event started.
- Event ended.
- Reward unlocked.

---

# 13. TECHNICAL ARCHITECTURE

## 13.1. Technology Stack

| Layer | Technology |
| --- | --- |
| Language | TypeScript |
| Game framework | Phaser 3 |
| Physics | Matter.js |
| Build tool | Vite |
| Frontend | HTML, CSS, TypeScript |
| Backend | Node.js |
| Backend framework | Fastify |
| Database | PostgreSQL |
| Cache | Redis |
| ORM | Prisma |
| Validation | Zod |
| Realtime communication | WebSocket |
| Deployment | Docker |
| Platform | Mobile Web / PWA |

## 13.2. Architecture Approach

Gunakan modular monolith pada tahap awal.

Alasan:

- Lebih mudah dikembangkan.
- Mengurangi kompleksitas deployment.
- Mempermudah debugging.
- Memungkinkan pemisahan modul ketika kebutuhan meningkat.

Microservices belum diperlukan pada MVP.

## 13.3. Client Architecture

```text
client/
└── src/
    ├── game/
    │   ├── scenes/
    │   │   ├── BootScene.ts
    │   │   ├── MenuScene.ts
    │   │   └── GameScene.ts
    │   ├── entities/
    │   │   ├── Block.ts
    │   │   └── Tower.ts
    │   ├── physics/
    │   │   ├── PhysicsManager.ts
    │   │   └── CollisionManager.ts
    │   ├── systems/
    │   │   ├── BlockGenerator.ts
    │   │   ├── RotationSystem.ts
    │   │   ├── DropSystem.ts
    │   │   └── ScoreSystem.ts
    │   └── camera/
    │       └── CameraManager.ts
    ├── ui/
    ├── services/
    │   ├── ApiClient.ts
    │   └── SocketClient.ts
    └── main.ts
```

## 13.4. Server Architecture

```text
server/
└── src/
    ├── modules/
    │   ├── auth/
    │   ├── players/
    │   ├── sessions/
    │   ├── scores/
    │   ├── leaderboard/
    │   ├── quiz/
    │   ├── challenges/
    │   ├── powerups/
    │   ├── events/
    │   └── rewards/
    ├── infrastructure/
    │   ├── database/
    │   ├── redis/
    │   └── websocket/
    └── main.ts
```

## 13.5. Shared Module

```text
shared/
├── types/
├── schemas/
├── constants/
└── game-rules/
```

Shared module digunakan untuk menyimpan tipe data, validasi, dan aturan permainan yang diperlukan klien maupun server.

---

# 14. DATABASE DESIGN

## 14.1. Core Tables

| Table | Purpose |
| --- | --- |
| users | Akun pemain |
| player_profiles | Informasi profil |
| game_sessions | Sesi permainan |
| score_records | Riwayat skor |
| quiz_questions | Bank pertanyaan |
| quiz_attempts | Riwayat jawaban |
| challenges | Challenge antarpemain |
| player_inventory | Item milik pemain |
| events | Konfigurasi event |
| event_participants | Partisipasi event |
| rewards | Data reward |
| reward_claims | Riwayat reward |

## 14.2. Important Relationships

- Satu user dapat memiliki banyak game sessions.
- Satu game session dapat menghasilkan satu atau beberapa score records sesuai aturan pencatatan.
- Satu user dapat memiliki banyak challenge.
- Challenge memiliki pengirim dan penerima.
- Satu user dapat memiliki banyak inventory items.
- Event dapat memiliki banyak peserta.

## 14.3. Data Integrity

Server menjadi sumber kebenaran untuk:

- Account ownership.
- Score verification.
- Quiz validation.
- Challenge validation.
- Inventory.
- Rewards.
- Event participation.

Klien tidak boleh menjadi otoritas tunggal untuk data kompetitif.

---

# 15. API DESIGN

Endpoint awal yang direkomendasikan:

| Method | Endpoint | Fungsi |
| --- | --- | --- |
| POST | /api/auth/register | Registrasi |
| POST | /api/auth/login | Login |
| GET | /api/player/profile | Profil pemain |
| POST | /api/game/sessions | Membuat sesi |
| POST | /api/game/sessions/:id/finish | Mengakhiri sesi |
| POST | /api/scores | Mengirim hasil |
| GET | /api/leaderboard/global | Leaderboard global |
| GET | /api/leaderboard/me | Posisi pemain |
| GET | /api/quiz/question | Mengambil pertanyaan |
| POST | /api/quiz/answer | Memvalidasi jawaban |
| POST | /api/challenges | Membuat challenge |
| GET | /api/challenges/inbox | Mengambil challenge |
| POST | /api/powerups/use | Menggunakan power-up |
| GET | /api/events/active | Event aktif |
| GET | /api/player/:id/tower | Mengambil snapshot tower |

Snapshot tower harus hanya memuat active chunk untuk tampilan pemain lain.

---

# 16. REALTIME COMMUNICATION

WebSocket digunakan untuk pembaruan yang perlu diterima tanpa polling berlebihan.

Event:

| Event | Fungsi |
| --- | --- |
| leaderboard:update | Perubahan leaderboard |
| score:new_record | Rekor baru |
| challenge:received | Challenge diterima |
| challenge:resolved | Challenge selesai |
| tower:chunk_update | Perubahan active chunk |
| event:started | Event dimulai |
| event:ended | Event berakhir |
| reward:unlocked | Reward terbuka |

Tidak diperlukan streaming seluruh gerakan balok pemain kepada semua pemain lain.

---

# 17. SECURITY & ANTI-CHEAT

## 17.1. General Principle

Game berjalan di browser, sehingga klien tidak dapat sepenuhnya dipercaya.

Sistem harus mengasumsikan bahwa sebagian data yang dikirim oleh klien dapat dimanipulasi.

## 17.2. Score Validation

Strategi:

- Server membuat session ID.
- Server memberikan seed permainan.
- Klien mencatat input penting.
- Klien mengirim ringkasan hasil dan data sesi yang diperlukan.
- Server memeriksa kewajaran skor.
- Skor masuk status pending.
- Skor baru masuk leaderboard setelah diverifikasi.

Untuk reward bernilai tinggi, dapat ditambahkan replay verification atau simulasi ulang di sisi server.

## 17.3. Challenge Validation

- Server memvalidasi pengirim dan target.
- Server memvalidasi jawaban quiz.
- Server memeriksa cooldown.
- Server memeriksa batas penggunaan.
- Server menentukan efek yang valid.
- Klien penerima hanya menerapkan efek yang telah diotorisasi.

## 17.4. Account Security

- Password harus di-hash.
- Token autentikasi dikelola dengan aman.
- API menggunakan rate limiting.
- Validasi input diterapkan pada setiap endpoint.
- Data pribadi pemain tidak ditampilkan secara berlebihan.

---

# 18. PERFORMANCE REQUIREMENTS

## 18.1. Mobile Performance

Prioritas:

- Responsivitas kontrol.
- Rendering stabil.
- Penggunaan memori terkendali.
- Pengurangan objek yang tidak terlihat.
- Pengelolaan physics object yang efisien.

## 18.2. Rendering Optimization

- Viewport culling untuk tower sendiri.
- Highest Chunk Only untuk tower pemain lain.
- Snapshot caching.
- Batasi frekuensi pembaruan snapshot.
- Hindari physics simulation untuk tower pemain lain.
- Gunakan texture atlas bila diperlukan.

## 18.3. Network Optimization

- Jangan mengirim seluruh data tower melalui leaderboard.
- Kirim overview terlebih dahulu.
- Ambil active chunk hanya saat diperlukan.
- Gunakan WebSocket untuk event penting.
- Gunakan pagination untuk leaderboard.

Target performa numerik harus ditetapkan setelah prototype diuji pada beberapa kelas perangkat.

---

# 19. MVP SCOPE

MVP bertujuan membuktikan bahwa core gameplay menyenangkan dan physics dapat berjalan stabil di mobile browser.

## 19.1. MVP Features

| Fitur | Prioritas |
| --- | --- |
| Seven tetromino blocks | P0 |
| Horizontal movement | P0 |
| 90° rotation | P0 |
| Drop mechanism | P0 |
| Matter.js physics | P0 |
| Vertical camera | P0 |
| Height calculation | P0 |
| Personal best | P0 |
| Restart / rebuild | P0 |
| Responsive mobile controls | P0 |
| Basic user account | P1 |
| Global leaderboard | P1 |
| Rolling 24-hour scoring | P1 |
| Tower snapshots | P1 |
| Highest Chunk Only rendering | P1 |
| Quiz system | P2 |
| Slingshot challenges | P2 |
| Power-ups | P2 |
| Events and rewards | P2 |

P0 merupakan fondasi permainan. P1 menambahkan kompetisi online dasar. P2 menambahkan interaksi dan variasi kompetitif.

## 19.2. Out of Scope for MVP

- Real-time multiplayer physics.
- Live shared tower simulation.
- Full rendering tower semua pemain.
- Sistem guild atau clan.
- Marketplace.
- Player trading.
- Complex social feed.
- Microservices architecture.

---

# 20. DEVELOPMENT ROADMAP

## Phase 1 — Physics Prototype

Tujuan: membuktikan bahwa core gameplay bekerja.

Pekerjaan:

1. Setup Phaser 3 dan Vite.
2. Integrasi Matter.js.
3. Membuat tujuh bentuk tetromino.
4. Implementasi rotasi 90°.
5. Horizontal movement.
6. Drop mechanism.
7. Collision detection.
8. Gravity dan friction tuning.
9. Height calculation.
10. Basic camera following.

Deliverable: prototype lokal yang dapat dimainkan.

## Phase 2 — Gameplay Polish

Pekerjaan:

1. UI gameplay.
2. Touch controls.
3. Preview balok berikutnya.
4. Personal best.
5. Collapse handling.
6. Restart/rebuild.
7. Audio dan visual feedback.
8. Physics optimization.

Deliverable: playable single-player game.

## Phase 3 — Online Infrastructure

Pekerjaan:

1. Backend setup.
2. User authentication.
3. PostgreSQL integration.
4. Game session management.
5. Score verification.
6. Redis integration.
7. Rolling leaderboard.
8. Tower snapshot system.
9. Highest Chunk Only rendering.

Deliverable: online competitive foundation.

## Phase 4 — Competitive Features

Pekerjaan:

1. Quiz database.
2. Quiz validation.
3. Challenge system.
4. Slingshot effects.
5. Cooldown and balancing.
6. Power-up system.
7. Event system.
8. Reward system.

Deliverable: competitive game experience.

## Phase 5 — Release Preparation

Pekerjaan:

1. PWA setup.
2. Browser compatibility.
3. Performance testing.
4. Security review.
5. Anti-cheat validation.
6. UI/UX refinement.
7. Deployment.
8. Monitoring and analytics.

Deliverable: initial public release.

---

# 21. SUCCESS METRICS

Keberhasilan game akan diukur berdasarkan beberapa indikator.

## Gameplay Metrics

- Average session duration.
- Average tower height.
- Personal best frequency.
- Number of rebuilds.
- Player return rate.

## Competitive Metrics

- Leaderboard participation.
- Number of valid score submissions.
- Challenge participation.
- Quiz completion rate.
- Event participation.

## Technical Metrics

- Client crash rate.
- Physics simulation stability.
- Average rendering performance.
- API response time.
- Score verification rejection rate.
- Snapshot delivery latency.

Target angka final ditetapkan setelah pengujian beta.

---

# 22. OPEN DESIGN DECISIONS

Beberapa hal masih perlu diputuskan sebelum implementasi penuh.

| Area | Rekomendasi awal | Status |
| --- | --- | --- |
| Rotation | 90° per input | Diputuskan |
| Other player rendering | Highest Chunk Only | Diputuskan |
| Chunk transition | Otomatis mengikuti current height | Diputuskan sebagai konsekuensi desain |
| Competition | Sliding 24-hour | Rekomendasi |
| Score | Highest valid tower height | Diputuskan |
| Block supply | Unlimited | Diputuskan |
| Quiz | General knowledge | Diputuskan |
| Target selection | Leaderboard selection | Diputuskan |
| Tower collapse | Rebuild, personal best tetap | Diputuskan |
| Collapse reset | Retain valid blocks atau reset penuh | Belum diputuskan |
| Challenge effects | Temporary only | Rekomendasi |
| Maximum challenge | Limited per 24 hours | Perlu kalibrasi |
| Chunk size | Configurable | Diputuskan sebagai pendekatan teknis |
| Physics parameters | Ditentukan lewat testing | Belum diputuskan |

---

# 23. FINAL PRODUCT DEFINITION

SANMAR UP! adalah mobile-first competitive physics stacking game yang mengajak pemain membangun menara setinggi mungkin menggunakan tujuh bentuk tetromino.

Pemain dapat menggerakkan, memutar sebesar 90°, dan menjatuhkan balok untuk membangun struktur yang stabil. Sistem fisika menghitung interaksi antarbalok, sementara kamera mengikuti perkembangan menara secara vertikal.

Pencapaian diukur berdasarkan tinggi menara dan dimasukkan ke dalam leaderboard global dengan sistem kompetisi berbasis waktu.

Interaksi antarpemain dilakukan melalui asynchronous quiz-based slingshot, power-up, dan event.

Untuk menjaga performa, tower milik pemain sendiri menggunakan rendering berdasarkan viewport, sedangkan tower pemain lain hanya menampilkan highest active chunk. Pendekatan ini menjaga informasi kompetitif tetap tersedia tanpa harus mengirim atau merender keseluruhan struktur.

**Prinsip utama SANMAR UP!:**

*Build your tower. Master the physics. Climb the leaderboard.*
