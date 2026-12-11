/**
 * Vertical chunk manager (D2, P1).
 *
 * Own-tower snapshots only contain the highest active chunk. Coordinates are
 * converted to the chunk-local, positive-up convention from KONTRAK §6.
 */

import {
  LIMITS,
  chunkBounds,
  chunkIndexForHeight,
  getShapeWorldSize,
  validateActiveChunk,
  type ActiveChunk,
  type ChunkBlock,
  type PhysicsBlock,
  type TowerSnapshotInput,
} from '@sanmar/shared';
import type { GameRules } from '../rules/GameRules.js';

export type ChunkTransition = 'none' | 'up' | 'down' | 'rebuilding';

export type BuildSnapshotInput = {
  rulesetId: string;
  rulesetVersion: string;
  currentHeightM: number;
  totalBlockCount: number;
  clientRevision: number;
  validBlocks: readonly PhysicsBlock[];
};

export type ChunkWorldBounds = {
  startHeightM: number;
  endHeightM: number;
  /** World Y of the chunk's lower edge (closer to the foundation). */
  bottomYWorldPx: number;
  /** World Y of the chunk's upper edge. */
  topYWorldPx: number;
};

export class ChunkManager {
  constructor(readonly rules: GameRules) {}

  get chunkHeightM(): number {
    return this.rules.config.chunkHeightM;
  }

  getActiveChunkIndex(heightM: number): number | null {
    return chunkIndexForHeight(heightM, this.chunkHeightM);
  }

  getChunkWorldBounds(chunkIndex: number): ChunkWorldBounds {
    const bounds = chunkBounds(chunkIndex, this.chunkHeightM);
    const { foundationTopY, worldPxPerMeter } = this.rules.config;
    return {
      ...bounds,
      bottomYWorldPx: foundationTopY - bounds.startHeightM * worldPxPerMeter,
      topYWorldPx: foundationTopY - bounds.endHeightM * worldPxPerMeter,
    };
  }

  getTransition(
    previousHeightM: number,
    currentHeightM: number,
  ): ChunkTransition {
    const current = this.getActiveChunkIndex(currentHeightM);
    const previous = this.getActiveChunkIndex(previousHeightM);
    if (current === null) {
      return previous === null ? 'none' : 'rebuilding';
    }
    if (previous === null) return 'up';
    if (current > previous) return 'up';
    if (current < previous) return 'down';
    return 'none';
  }

  buildActiveChunk(
    heightM: number,
    validBlocks: readonly PhysicsBlock[],
  ): ActiveChunk | null {
    const chunkIndex = this.getActiveChunkIndex(heightM);
    if (chunkIndex === null) return null;

    const world = this.getChunkWorldBounds(chunkIndex);
    const intersecting = validBlocks
      .filter((block) => this.intersectsChunk(block, world))
      .slice()
      .sort((a, b) => {
        if (a.topYWorldPx !== b.topYWorldPx) {
          return a.topYWorldPx - b.topYWorldPx;
        }
        return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
      });

    const capped = intersecting.slice(0, LIMITS.maxSnapshotBlocks);
    const blocks: ChunkBlock[] = capped.map((block) => ({
      id: block.id,
      type: block.type,
      xWorldPx: block.xWorldPx,
      yFromChunkBottomWorldPx: world.bottomYWorldPx - block.yWorldPx,
      rotationDeg: normalizeRotationDeg(block.rotationDeg),
    }));

    return {
      chunkIndex,
      startHeightM: world.startHeightM,
      endHeightM: world.endHeightM,
      blocks,
    };
  }

  buildSnapshotInput(input: BuildSnapshotInput): TowerSnapshotInput {
    const activeChunk = this.buildActiveChunk(
      input.currentHeightM,
      input.validBlocks,
    );
    return {
      rulesetId: input.rulesetId,
      rulesetVersion: input.rulesetVersion,
      currentHeightM: input.currentHeightM,
      totalBlockCount: input.totalBlockCount,
      clientRevision: input.clientRevision,
      activeChunk,
    };
  }

  validateSnapshot(input: TowerSnapshotInput): { ok: true } | { ok: false; reason: string } {
    return validateActiveChunk(
      input.activeChunk,
      input.currentHeightM,
      this.chunkHeightM,
      LIMITS.maxSnapshotBlocks,
    );
  }

  private intersectsChunk(
    block: PhysicsBlock,
    world: ChunkWorldBounds,
  ): boolean {
    if (!Number.isFinite(block.topYWorldPx) || !Number.isFinite(block.yWorldPx)) {
      return false;
    }
    const size = getShapeWorldSize(
      block.type,
      block.rotationDeg,
      this.rules.config.cellSizeWorldPx,
    );
    const blockBottomY = block.topYWorldPx + size.heightWorldPx;
    const epsilon = 0.01;
    return (
      block.topYWorldPx <= world.bottomYWorldPx + epsilon &&
      blockBottomY >= world.topYWorldPx - epsilon
    );
  }
}

function normalizeRotationDeg(value: number): number {
  if (!Number.isFinite(value)) return 0;
  const normalized = ((value % 360) + 360) % 360;
  return normalized === 360 ? 0 : normalized;
}
