import {
  POWER_UP_CATEGORIES,
  POWER_UP_KINDS,
  type InventoryItemDto,
  type PowerUpCategory,
  type PowerUpKind,
  type PowerUpDto,
} from '@sanmar/shared';
import type { PowerUpRecord, PowerUpStore } from '../../store/powerups.js';

/**
 * Static catalog. Names and descriptions are player facing, so they are written
 * once here and served through `GET /api/powerups`.
 *
 * Numeric values are placeholders until the playtest with D2: durations and
 * cooldowns are documented in `docs/HANDOFF-D5.md` as numbers to calibrate.
 */
const CATALOG: PowerUpRecord[] = [
  {
    id: 'puw_shield',
    kind: 'shield',
    name: 'Perisai',
    description: 'Menahan satu blok yang jatuh keluar jalur tanpa kehilangan tinggi.',
    category: 'defensive',
    durationMs: 6_000,
    cooldownMs: 120_000,
    usageLimit: 5,
  },
  {
    id: 'puw_stabilizer',
    kind: 'stabilizer',
    name: 'Penstabil',
    description: 'Menambah redaman goyangan menara selama beberapa detik.',
    category: 'defensive',
    durationMs: 5_000,
    cooldownMs: 120_000,
    usageLimit: 5,
  },
  {
    id: 'puw_anchor',
    kind: 'anchor',
    name: 'Jangkar',
    description: 'Menahan dasar menara agar tidak bergeser.',
    category: 'defensive',
    durationMs: 4_000,
    cooldownMs: 150_000,
    usageLimit: 4,
  },
  {
    id: 'puw_magnet',
    kind: 'magnet',
    name: 'Magnet',
    description: 'Menarik blok berikutnya sedikit ke arah tumpukan yang ada.',
    category: 'assistance',
    durationMs: 6_000,
    cooldownMs: 90_000,
    usageLimit: 6,
  },
  {
    id: 'puw_slow_motion',
    kind: 'slow_motion',
    name: 'Gerak Lambat',
    description: 'Memperlambat laju blok supaya penempatan lebih mudah.',
    category: 'assistance',
    durationMs: 4_000,
    cooldownMs: 150_000,
    usageLimit: 4,
  },
  {
    id: 'puw_preview',
    kind: 'preview',
    name: 'Pratinjau',
    description: 'Menampilkan titik jatuh blok berikutnya.',
    category: 'assistance',
    durationMs: 8_000,
    cooldownMs: 60_000,
    usageLimit: 8,
  },
  {
    id: 'puw_special_block',
    kind: 'special_block',
    name: 'Blok Spesial',
    description: 'Blok berikutnya menjadi blok spesial dari ruleset aktif.',
    category: 'event',
    durationMs: 8_000,
    cooldownMs: 180_000,
    usageLimit: 3,
  },
  {
    id: 'puw_gravity_modifier',
    kind: 'gravity_modifier',
    name: 'Pengubah Gravitasi',
    description: 'Mengubah gravitasi sementara sesuai ruleset aktif.',
    category: 'event',
    durationMs: 5_000,
    cooldownMs: 180_000,
    usageLimit: 3,
  },
  {
    id: 'puw_precision_drop',
    kind: 'precision_drop',
    name: 'Jatuh Presisi',
    description: 'Blok mendarat lebih presisi di atas tumpukan.',
    category: 'assistance',
    durationMs: 6_000,
    cooldownMs: 90_000,
    usageLimit: 6,
  },
];

// Guards against a typo in the catalog: every kind and category comes from shared.
for (const entry of CATALOG) {
  if (!POWER_UP_KINDS.includes(entry.kind)) throw new Error(`unknown kind ${entry.kind}`);
  if (!POWER_UP_CATEGORIES.includes(entry.category)) {
    throw new Error(`unknown category ${entry.category}`);
  }
}

export const POWER_UP_CATALOG: readonly PowerUpRecord[] = CATALOG;

export function toPowerUpDto(record: PowerUpRecord): PowerUpDto {
  return {
    powerUpId: record.id,
    kind: record.kind,
    name: record.name,
    description: record.description,
    category: record.category,
    durationMs: record.durationMs,
    cooldownMs: record.cooldownMs,
    usageLimit: record.usageLimit,
  };
}
