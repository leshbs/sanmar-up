/**
 * Vertical camera (D2, P0).
 *
 * The camera follows the current tower peak, not the personal best. It only
 * decides what to render: culling must never remove physics bodies that still
 * support the structure.
 */

import type { PhysicsBlock } from '@sanmar/shared';
import type { GameRules } from '../rules/GameRules.js';

export type CameraConfig = {
  viewportWidthWorldPx: number;
  viewportHeightWorldPx: number;
  /** Space kept above the tower peak so the player can place the next block. */
  shoulderSpaceWorldPx: number;
  /** Exponential follow time constant. 0 snaps immediately. */
  followSmoothingMs: number;
  /** Do not move for tiny height changes. */
  deadZoneWorldPx: number;
  maxFollowSpeedWorldPxPerSec: number;
  foundationTopY: number;
};

export type CameraViewport = {
  topYWorldPx: number;
  bottomYWorldPx: number;
  centerYWorldPx: number;
};

export type CameraManagerOptions = Partial<CameraConfig>;

export class CameraManager {
  readonly config: CameraConfig;
  private readonly rules: GameRules;
  private centerYWorldPxValue: number;

  constructor(rules: GameRules, options: CameraManagerOptions = {}) {
    this.rules = rules;
    this.config = {
      viewportWidthWorldPx:
        rules.config.boardRightWorldPx - rules.config.boardLeftWorldPx,
      viewportHeightWorldPx: 900,
      shoulderSpaceWorldPx: 200,
      followSmoothingMs: 250,
      deadZoneWorldPx: 16,
      maxFollowSpeedWorldPxPerSec: 3_000,
      foundationTopY: rules.config.foundationTopY,
      ...options,
    };
    this.centerYWorldPxValue = this.initialCenterY();
  }

  private initialCenterY(): number {
    return (
      this.config.foundationTopY -
      this.config.shoulderSpaceWorldPx +
      this.config.viewportHeightWorldPx / 2
    );
  }

  /**
   * @param deltaMs frame delta
   * @param highestTopYWorldPx current valid tower top, or null when rebuilding
   * @param hasStructure whether a valid structure currently exists
   */
  update(
    deltaMs: number,
    highestTopYWorldPx: number | null,
    hasStructure: boolean,
  ): void {
    if (!Number.isFinite(deltaMs) || deltaMs <= 0) return;

    const peakY =
      hasStructure && highestTopYWorldPx !== null
        ? highestTopYWorldPx
        : this.config.foundationTopY;
    const desiredTopY = peakY - this.config.shoulderSpaceWorldPx;
    const desiredCenterY =
      desiredTopY + this.config.viewportHeightWorldPx / 2;
    const diff = desiredCenterY - this.centerYWorldPxValue;

    if (Math.abs(diff) <= this.config.deadZoneWorldPx) return;

    let step: number;
    if (this.config.followSmoothingMs <= 0) {
      step = diff;
    } else {
      const alpha = 1 - Math.exp(-deltaMs / this.config.followSmoothingMs);
      step = diff * alpha;
      const maxStep =
        (this.config.maxFollowSpeedWorldPxPerSec * deltaMs) / 1_000;
      if (Math.abs(step) > maxStep) {
        step = Math.sign(step) * maxStep;
      }
    }
    this.centerYWorldPxValue += step;
  }

  get viewport(): CameraViewport {
    return {
      topYWorldPx:
        this.centerYWorldPxValue - this.config.viewportHeightWorldPx / 2,
      bottomYWorldPx:
        this.centerYWorldPxValue + this.config.viewportHeightWorldPx / 2,
      centerYWorldPx: this.centerYWorldPxValue,
    };
  }

  get centerYWorldPx(): number {
    return this.centerYWorldPxValue;
  }

  reset(): void {
    this.centerYWorldPxValue = this.initialCenterY();
  }

  /**
   * Render culling only. The returned blocks are a subset of the physics
   * snapshot; callers must not remove bodies based on this result.
   */
  getVisibleBlocks(
    blocks: readonly PhysicsBlock[],
    paddingWorldPx = 0,
  ): PhysicsBlock[] {
    return blocks.filter((block) => this.isBlockVisible(block, paddingWorldPx));
  }

  isBlockVisible(block: PhysicsBlock, paddingWorldPx = 0): boolean {
    const height = this.blockHeightWorldPx(block);
    const viewport = this.viewport;
    const top = block.topYWorldPx;
    const bottom = block.topYWorldPx + height;
    return (
      bottom >= viewport.topYWorldPx - paddingWorldPx &&
      top <= viewport.bottomYWorldPx + paddingWorldPx
    );
  }

  private blockHeightWorldPx(block: PhysicsBlock): number {
    return this.rules.blockWorldSize(block.type, block.rotationDeg)
      .heightWorldPx;
  }
}
