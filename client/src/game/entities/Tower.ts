/**
 * Tower state (D2): valid structure, current height, collapse, and snapshot
 * input. Physics bodies live in D1; this class only reads snapshots/contacts.
 */

import type {
  ContactEdge,
  PhysicsBlock,
  TowerSnapshotInput,
} from '@sanmar/shared';
import { GameRules, type TowerMeasurements } from '../rules/GameRules.js';
import type { ChunkManager } from '../systems/ChunkManager.js';

export type TowerUpdate = TowerMeasurements & {
  previousHeightM: number;
  collapsed: boolean;
  dropM: number;
};

export class Tower {
  private currentHeightMValue = 0;
  private highestTopYWorldPxValue: number | null = null;
  private validBlocksValue: readonly PhysicsBlock[] = [];
  private validBlockIdsValue: ReadonlySet<string> = new Set<string>();
  private detachedBlockIdsValue: readonly string[] = [];

  constructor(readonly rules: GameRules) {}

  /**
   * Recompute the tower from the latest physics snapshot. Calling this while a
   * block is still falling is safe: only settled blocks connected to the
   * foundation count, so the height can temporarily drop during a collapse.
   */
  update(
    blocks: readonly PhysicsBlock[],
    contactEdges: readonly ContactEdge[],
  ): TowerUpdate {
    const previousHeightM = this.currentHeightMValue;
    const measurements = this.rules.computeTowerMeasurements(
      blocks,
      contactEdges,
    );

    this.currentHeightMValue = measurements.currentHeightM;
    this.highestTopYWorldPxValue = measurements.highestTopYWorldPx;
    this.validBlocksValue = measurements.validBlocks;
    this.validBlockIdsValue = measurements.validBlockIds;
    this.detachedBlockIdsValue = measurements.detachedBlockIds;

    const collapse = this.rules.classifyCollapse(
      previousHeightM,
      measurements.currentHeightM,
    );

    return {
      ...measurements,
      previousHeightM,
      collapsed: collapse.collapsed,
      dropM: collapse.dropM,
    };
  }

  get currentHeightM(): number {
    return this.currentHeightMValue;
  }

  get highestTopYWorldPx(): number | null {
    return this.highestTopYWorldPxValue;
  }

  get validBlocks(): readonly PhysicsBlock[] {
    return this.validBlocksValue;
  }

  get validBlockIds(): ReadonlySet<string> {
    return this.validBlockIdsValue;
  }

  get detachedBlockIds(): readonly string[] {
    return this.detachedBlockIdsValue;
  }

  get blockCount(): number {
    return this.validBlocksValue.length;
  }

  get hasValidStructure(): boolean {
    return this.validBlocksValue.length > 0;
  }

  /** Foundation-relative height used for spawning the next aiming block. */
  getPlacementTopYWorldPx(): number {
    return this.highestTopYWorldPxValue ?? this.rules.config.foundationTopY;
  }

  buildSnapshotInput(
    chunkManager: ChunkManager,
    rulesetId: string,
    rulesetVersion: string,
    clientRevision: number,
  ): TowerSnapshotInput {
    return chunkManager.buildSnapshotInput({
      rulesetId,
      rulesetVersion,
      currentHeightM: this.currentHeightMValue,
      totalBlockCount: this.validBlocksValue.length,
      clientRevision,
      validBlocks: this.validBlocksValue,
    });
  }

  /** Forget the structure but keep D2 score state elsewhere. */
  resetStructure(): void {
    this.currentHeightMValue = 0;
    this.highestTopYWorldPxValue = null;
    this.validBlocksValue = [];
    this.validBlockIdsValue = new Set<string>();
    this.detachedBlockIdsValue = [];
  }
}
