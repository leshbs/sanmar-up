import { DEFAULT_RULESET_ID } from './constants.js';
import type { ActionKind, ActiveChunk, Ruleset, RulesetConfig } from './types.js';

/**
 * v1 ruleset. One source of truth for both client and server, so chunk indices
 * and height limits cannot drift between D2 (tower) and D4 (server).
 */
export const STANDARD_RULESET: Ruleset = {
  rulesetId: DEFAULT_RULESET_ID,
  rulesetVersion: '1.0.0',
  config: {
    chunkHeightM: 100,
    worldPxPerMeter: 50,
    cellSizeWorldPx: 40,
    maxHeightM: 100_000,
    maxBlocksPerTower: 20_000,
    gravity: 1,
    allowedActionKinds: ['spawn', 'move', 'rotate', 'drop', 'settle', 'rebuild'] satisfies ActionKind[],
    score: {
      minHeightM: 0,
      maxHeightMPerAcceptedAction: 500,
    },
  },
};

const RULESETS: Readonly<Record<string, Ruleset>> = {
  [STANDARD_RULESET.rulesetId]: STANDARD_RULESET,
};

export function getRuleset(rulesetId: string): Ruleset | null {
  return RULESETS[rulesetId] ?? null;
}

export function listRulesets(): Ruleset[] {
  return Object.values(RULESETS);
}

/** Deep copy so a caller cannot mutate the shared ruleset singleton. */
export function cloneRulesetConfig(config: RulesetConfig): RulesetConfig {
  return {
    ...config,
    allowedActionKinds: [...config.allowedActionKinds],
    score: { ...config.score },
  };
}

/**
 * Contract section 6: for positive height the active chunk index is
 * `max(0, ceil(height / chunkHeightM) - 1)`. Height 0 with no valid structure
 * has no chunk (`null`).
 */
export function chunkIndexForHeight(heightM: number, chunkHeightM: number): number | null {
  if (!Number.isFinite(heightM) || !Number.isFinite(chunkHeightM) || chunkHeightM <= 0) {
    return null;
  }
  if (heightM <= 0) return null;
  return Math.max(0, Math.ceil(heightM / chunkHeightM) - 1);
}

export function chunkBounds(
  chunkIndex: number,
  chunkHeightM: number,
): { startHeightM: number; endHeightM: number } {
  return {
    startHeightM: chunkIndex * chunkHeightM,
    endHeightM: (chunkIndex + 1) * chunkHeightM,
  };
}

/**
 * Server-side structural checks for a snapshot's active chunk. Pure function so
 * it is also usable by D2 fixtures.
 */
export function validateActiveChunk(
  chunk: ActiveChunk | null,
  currentHeightM: number,
  chunkHeightM: number,
  maxBlocks: number,
): { ok: true } | { ok: false; reason: string } {
  const expectedIndex = chunkIndexForHeight(currentHeightM, chunkHeightM);
  if (expectedIndex === null) {
    return chunk === null ? { ok: true } : { ok: false, reason: 'chunk must be null when height is 0' };
  }
  if (chunk === null) {
    return { ok: false, reason: 'chunk is required for a positive height' };
  }
  if (chunk.chunkIndex !== expectedIndex) {
    return { ok: false, reason: 'chunkIndex does not match current height' };
  }
  const bounds = chunkBounds(chunk.chunkIndex, chunkHeightM);
  if (chunk.startHeightM !== bounds.startHeightM || chunk.endHeightM !== bounds.endHeightM) {
    return { ok: false, reason: 'chunk height bounds do not match the ruleset chunk size' };
  }
  if (chunk.blocks.length > maxBlocks) {
    return { ok: false, reason: 'too many blocks in active chunk' };
  }
  const seen = new Set<string>();
  for (const block of chunk.blocks) {
    if (seen.has(block.id)) {
      return { ok: false, reason: 'duplicate block id in active chunk' };
    }
    seen.add(block.id);
    if (!Number.isFinite(block.xWorldPx) || !Number.isFinite(block.yFromChunkBottomWorldPx)) {
      return { ok: false, reason: 'block coordinates must be finite' };
    }
    if (!Number.isFinite(block.rotationDeg) || block.rotationDeg < 0 || block.rotationDeg >= 360) {
      return { ok: false, reason: 'block rotationDeg must be in [0, 360)' };
    }
  }
  return { ok: true };
}
