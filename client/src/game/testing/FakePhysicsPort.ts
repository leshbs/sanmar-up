/**
 * Deterministic fake physics (D2).
 *
 * Implements the same `PhysicsPort`/`PhysicsModifierPort` contract as the real
 * Matter adapter so gameplay rules can be developed and tested without Phaser
 * or Matter.js. It is intentionally simple, but it models aiming placement,
 * clockwise rotation, dropping, landing, settling, contacts, and collapse
 * scenarios.
 */

import {
  getShapeWorldSize,
  type BlockPhase,
  type BlockType,
  type ContactEdge,
  type PhysicsBlock,
  type PhysicsFailureReason,
  type PhysicsModifierPort,
  type PhysicsPort,
  type PhysicsResult,
} from '@sanmar/shared';
import type { GameRules } from '../rules/GameRules.js';

type FakeBlock = {
  id: string;
  type: BlockType;
  phase: BlockPhase;
  xWorldPx: number;
  yWorldPx: number;
  rotationDeg: number;
  vxWorldPxPerSec: number;
  vyWorldPxPerSec: number;
  angularDegPerSec: number;
  landedAtMs: number | null;
};

export type FakePhysicsOptions = {
  foundationTopY?: number;
  boardLeftWorldPx?: number;
  boardRightWorldPx?: number;
  cellSizeWorldPx?: number;
  gravityWorldPxPerSec2?: number;
  maxFallSpeedWorldPxPerSec?: number;
  settleDurationMs?: number;
  outOfBoundsBottomY?: number;
  autoContacts?: boolean;
};

export type SettledBlockInput = {
  id: string;
  type: BlockType;
  xWorldPx: number;
  topYWorldPx: number;
  rotationDeg?: number;
};

const EPSILON = 0.01;

export class FakePhysicsPort implements PhysicsPort, PhysicsModifierPort {
  private readonly foundationTopY: number;
  private readonly boardLeftWorldPx: number;
  private readonly boardRightWorldPx: number;
  private readonly cellSizeWorldPx: number;
  private readonly gravityWorldPxPerSec2: number;
  private readonly maxFallSpeedWorldPxPerSec: number;
  private readonly baseSettleDurationMs: number;
  private readonly outOfBoundsBottomY: number;
  private readonly autoContacts: boolean;
  private readonly blocks = new Map<string, FakeBlock>();
  private manualContacts: readonly ContactEdge[] | null = null;
  private timeMs = 0;
  private gravityMultiplier = 1;
  private stabilityMultiplier = 1;

  constructor(rules: GameRules, options: FakePhysicsOptions = {}) {
    this.foundationTopY =
      options.foundationTopY ?? rules.config.foundationTopY;
    this.boardLeftWorldPx =
      options.boardLeftWorldPx ?? rules.config.boardLeftWorldPx;
    this.boardRightWorldPx =
      options.boardRightWorldPx ?? rules.config.boardRightWorldPx;
    this.cellSizeWorldPx =
      options.cellSizeWorldPx ?? rules.config.cellSizeWorldPx;
    this.gravityWorldPxPerSec2 = options.gravityWorldPxPerSec2 ?? 1_800;
    this.maxFallSpeedWorldPxPerSec = options.maxFallSpeedWorldPxPerSec ?? 2_500;
    this.baseSettleDurationMs = options.settleDurationMs ?? 120;
    this.outOfBoundsBottomY =
      options.outOfBoundsBottomY ?? this.foundationTopY + 300;
    this.autoContacts = options.autoContacts ?? true;
  }

  get time(): number {
    return this.timeMs;
  }

  get gravityScale(): number {
    return this.gravityMultiplier;
  }

  createAimingBlock(
    id: string,
    type: BlockType,
    xWorldPx: number,
    yWorldPx: number,
  ): PhysicsResult {
    if (this.blocks.has(id)) return fail('INVALID_STATE');
    if (!Number.isFinite(xWorldPx) || !Number.isFinite(yWorldPx)) {
      return fail('OUT_OF_BOUNDS');
    }

    const block: FakeBlock = {
      id,
      type,
      phase: 'aiming',
      xWorldPx,
      yWorldPx,
      rotationDeg: 0,
      vxWorldPxPerSec: 0,
      vyWorldPxPerSec: 0,
      angularDegPerSec: 0,
      landedAtMs: null,
    };

    const placement = this.validatePlacement(block);
    if (!placement.ok) return placement;
    this.blocks.set(id, block);
    return ok();
  }

  moveAimingBlock(id: string, xWorldPx: number): PhysicsResult {
    const block = this.blocks.get(id);
    if (!block) return fail('NOT_FOUND');
    if (block.phase !== 'aiming') return fail('INVALID_STATE');
    if (!Number.isFinite(xWorldPx)) return fail('OUT_OF_BOUNDS');

    const previousX = block.xWorldPx;
    block.xWorldPx = xWorldPx;
    const placement = this.validatePlacement(block);
    if (!placement.ok) {
      block.xWorldPx = previousX;
      return placement;
    }
    return ok();
  }

  rotateClockwise90(id: string): PhysicsResult {
    const block = this.blocks.get(id);
    if (!block) return fail('NOT_FOUND');
    if (block.phase !== 'aiming') return fail('INVALID_STATE');

    const previousRotation = block.rotationDeg;
    block.rotationDeg = (block.rotationDeg + 90) % 360;
    const placement = this.validatePlacement(block);
    if (!placement.ok) {
      block.rotationDeg = previousRotation;
      return placement;
    }
    return ok();
  }

  drop(id: string): PhysicsResult {
    const block = this.blocks.get(id);
    if (!block) return fail('NOT_FOUND');
    if (block.phase !== 'aiming') return fail('INVALID_STATE');

    block.phase = 'falling';
    block.vxWorldPxPerSec = 0;
    block.vyWorldPxPerSec = 0;
    block.angularDegPerSec = 0;
    block.landedAtMs = null;
    return ok();
  }

  step(fixedDeltaMs: number): void {
    if (!Number.isFinite(fixedDeltaMs) || fixedDeltaMs <= 0) return;

    this.timeMs += fixedDeltaMs;
    const deltaSeconds = fixedDeltaMs / 1_000;
    const toRemove: string[] = [];

    for (const block of this.blocks.values()) {
      if (block.phase !== 'falling') continue;

      if (block.landedAtMs !== null) {
        const settleDuration = this.settleDurationMs();
        if (this.timeMs - block.landedAtMs >= settleDuration) {
          block.phase = 'settled';
        }
        continue;
      }

      block.vyWorldPxPerSec +=
        this.gravityWorldPxPerSec2 * this.gravityMultiplier * deltaSeconds;
      if (block.vyWorldPxPerSec > this.maxFallSpeedWorldPxPerSec) {
        block.vyWorldPxPerSec = this.maxFallSpeedWorldPxPerSec;
      }
      block.xWorldPx += block.vxWorldPxPerSec * deltaSeconds;
      block.yWorldPx += block.vyWorldPxPerSec * deltaSeconds;

      const size = this.sizeOf(block);
      const bottomY = block.yWorldPx + size.heightWorldPx / 2;
      const supportTopY = this.findSupportTopY(block);
      if (supportTopY !== null && bottomY >= supportTopY - 0.5) {
        block.yWorldPx = supportTopY - size.heightWorldPx / 2;
        block.vxWorldPxPerSec = 0;
        block.vyWorldPxPerSec = 0;
        block.angularDegPerSec = 0;
        block.landedAtMs = this.timeMs;
        continue;
      }

      if (bottomY > this.outOfBoundsBottomY) {
        toRemove.push(block.id);
      }
    }

    this.removeBlocks(toRemove);
  }

  getBlocks(): readonly PhysicsBlock[] {
    return Array.from(this.blocks.values()).map((block) =>
      this.toSnapshot(block),
    );
  }

  getBlock(id: string): PhysicsBlock | undefined {
    const block = this.blocks.get(id);
    return block ? this.toSnapshot(block) : undefined;
  }

  getContactEdges(): readonly ContactEdge[] {
    if (this.manualContacts !== null) {
      return this.manualContacts.map((edge) => ({ ...edge }));
    }
    if (!this.autoContacts) return [];

    const result: ContactEdge[] = [];
    const seen = new Set<string>();
    const push = (a: string, b: string): void => {
      if (a === b) return;
      const [first, second] = a < b ? [a, b] : [b, a];
      const key = `${first}::${second}`;
      if (seen.has(key)) return;
      seen.add(key);
      result.push({ a: first, b: second });
    };

    const physicalBlocks = Array.from(this.blocks.values()).filter(
      (block) => block.phase === 'falling' || block.phase === 'settled',
    );

    for (const block of physicalBlocks) {
      const size = this.sizeOf(block);
      const left = block.xWorldPx - size.widthWorldPx / 2;
      const right = block.xWorldPx + size.widthWorldPx / 2;
      const top = block.yWorldPx - size.heightWorldPx / 2;
      const bottom = block.yWorldPx + size.heightWorldPx / 2;

      if (
        Math.abs(bottom - this.foundationTopY) <= 1 &&
        right >= this.boardLeftWorldPx &&
        left <= this.boardRightWorldPx
      ) {
        push(block.id, 'foundation');
      }

      for (const other of physicalBlocks) {
        if (other.id === block.id) continue;
        if (other.id < block.id) continue;
        const otherSize = this.sizeOf(other);
        const otherLeft = other.xWorldPx - otherSize.widthWorldPx / 2;
        const otherRight = other.xWorldPx + otherSize.widthWorldPx / 2;
        const otherTop = other.yWorldPx - otherSize.heightWorldPx / 2;
        const otherBottom = other.yWorldPx + otherSize.heightWorldPx / 2;
        const overlapsX = left <= otherRight + 1 && right >= otherLeft - 1;
        const overlapsY = top <= otherBottom + 1 && bottom >= otherTop - 1;
        if (overlapsX && overlapsY) push(block.id, other.id);
      }
    }

    return result;
  }

  removeBlocks(ids: readonly string[]): void {
    for (const id of ids) this.blocks.delete(id);
  }

  reset(): void {
    this.blocks.clear();
    this.manualContacts = null;
    this.timeMs = 0;
    this.gravityMultiplier = 1;
    this.stabilityMultiplier = 1;
  }

  setGravityMultiplier(multiplier: number): void {
    if (!Number.isFinite(multiplier) || multiplier <= 0) return;
    this.gravityMultiplier = multiplier;
  }

  setStabilityMultiplier(multiplier: number): void {
    if (!Number.isFinite(multiplier) || multiplier <= 0) return;
    this.stabilityMultiplier = multiplier;
  }

  applyImpulseToBlocks(
    ids: readonly string[],
    impulse: {
      xWorldPxPerSec: number;
      yWorldPxPerSec: number;
      angularDegPerSec?: number;
    },
  ): PhysicsResult {
    let found = false;
    for (const id of ids) {
      const block = this.blocks.get(id);
      if (!block) continue;
      if (block.phase === 'removed') continue;
      found = true;
      if (block.phase === 'aiming') continue;
      block.vxWorldPxPerSec += impulse.xWorldPxPerSec;
      block.vyWorldPxPerSec += impulse.yWorldPxPerSec;
      block.angularDegPerSec += impulse.angularDegPerSec ?? 0;
      block.phase = 'falling';
      block.landedAtMs = null;
    }
    return found ? ok() : fail('NOT_FOUND');
  }

  /* ---------------------------------------------------------------- */
  /* Test helpers                                                      */
  /* ---------------------------------------------------------------- */

  addSettledBlock(input: SettledBlockInput): void {
    const size = getShapeWorldSize(
      input.type,
      input.rotationDeg ?? 0,
      this.cellSizeWorldPx,
    );
    this.blocks.set(input.id, {
      id: input.id,
      type: input.type,
      phase: 'settled',
      xWorldPx: input.xWorldPx,
      yWorldPx: input.topYWorldPx + size.heightWorldPx / 2,
      rotationDeg: input.rotationDeg ?? 0,
      vxWorldPxPerSec: 0,
      vyWorldPxPerSec: 0,
      angularDegPerSec: 0,
      landedAtMs: this.timeMs,
    });
  }

  teleportBlock(
    id: string,
    update: {
      xWorldPx?: number;
      topYWorldPx?: number;
      rotationDeg?: number;
      phase?: BlockPhase;
    },
  ): PhysicsResult {
    const block = this.blocks.get(id);
    if (!block) return fail('NOT_FOUND');
    const rotation = update.rotationDeg ?? block.rotationDeg;
    const size = getShapeWorldSize(block.type, rotation, this.cellSizeWorldPx);
    if (update.xWorldPx !== undefined) block.xWorldPx = update.xWorldPx;
    if (update.rotationDeg !== undefined) block.rotationDeg = update.rotationDeg;
    if (update.topYWorldPx !== undefined) {
      block.yWorldPx = update.topYWorldPx + size.heightWorldPx / 2;
    }
    if (update.phase !== undefined) block.phase = update.phase;
    block.vxWorldPxPerSec = 0;
    block.vyWorldPxPerSec = 0;
    block.angularDegPerSec = 0;
    block.landedAtMs = this.timeMs;
    return ok();
  }

  setBlockPhase(id: string, phase: BlockPhase): void {
    const block = this.blocks.get(id);
    if (block) block.phase = phase;
  }

  setManualContactEdges(edges: readonly ContactEdge[] | null): void {
    this.manualContacts = edges;
  }

  forceSettleAll(): void {
    for (const block of this.blocks.values()) {
      if (block.phase === 'falling') block.phase = 'settled';
    }
  }

  /* ---------------------------------------------------------------- */

  private validatePlacement(
    block: FakeBlock,
  ): { ok: true } | { ok: false; reason: PhysicsFailureReason } {
    const size = this.sizeOf(block);
    const left = block.xWorldPx - size.widthWorldPx / 2;
    const right = block.xWorldPx + size.widthWorldPx / 2;
    if (
      left < this.boardLeftWorldPx - EPSILON ||
      right > this.boardRightWorldPx + EPSILON
    ) {
      return fail('OUT_OF_BOUNDS');
    }

    const top = block.yWorldPx - size.heightWorldPx / 2;
    const bottom = block.yWorldPx + size.heightWorldPx / 2;
    if (top > this.outOfBoundsBottomY) return fail('OUT_OF_BOUNDS');

    for (const other of this.blocks.values()) {
      if (other.id === block.id) continue;
      if (other.phase === 'removed') continue;
      const otherSize = this.sizeOf(other);
      const otherLeft = other.xWorldPx - otherSize.widthWorldPx / 2;
      const otherRight = other.xWorldPx + otherSize.widthWorldPx / 2;
      const otherTop = other.yWorldPx - otherSize.heightWorldPx / 2;
      const otherBottom = other.yWorldPx + otherSize.heightWorldPx / 2;
      if (
        left < otherRight - EPSILON &&
        right > otherLeft + EPSILON &&
        top < otherBottom - EPSILON &&
        bottom > otherTop + EPSILON
      ) {
        return fail('OVERLAP');
      }
    }

    return ok();
  }

  private findSupportTopY(block: FakeBlock): number | null {
    const size = this.sizeOf(block);
    const left = block.xWorldPx - size.widthWorldPx / 2;
    const right = block.xWorldPx + size.widthWorldPx / 2;
    const top = block.yWorldPx - size.heightWorldPx / 2;
    const bottom = block.yWorldPx + size.heightWorldPx / 2;

    let best: number | null = null;
    if (right > this.boardLeftWorldPx && left < this.boardRightWorldPx) {
      if (bottom >= this.foundationTopY - 0.5 && top <= this.foundationTopY + 1) {
        best = this.foundationTopY;
      }
    }

    for (const other of this.blocks.values()) {
      if (other.id === block.id) continue;
      if (other.phase !== 'settled') continue;
      const otherSize = this.sizeOf(other);
      const otherLeft = other.xWorldPx - otherSize.widthWorldPx / 2;
      const otherRight = other.xWorldPx + otherSize.widthWorldPx / 2;
      const horizontalOverlap =
        right > otherLeft + EPSILON && left < otherRight - EPSILON;
      if (!horizontalOverlap) continue;
      const surface = other.yWorldPx - otherSize.heightWorldPx / 2;
      if (bottom >= surface - 0.5 && top <= surface + 1) {
        if (best === null || surface < best) best = surface;
      }
    }

    return best;
  }

  private sizeOf(block: FakeBlock): {
    widthWorldPx: number;
    heightWorldPx: number;
  } {
    return getShapeWorldSize(
      block.type,
      block.rotationDeg,
      this.cellSizeWorldPx,
    );
  }

  private settleDurationMs(): number {
    return this.baseSettleDurationMs / Math.max(0.1, this.stabilityMultiplier);
  }

  private toSnapshot(block: FakeBlock): PhysicsBlock {
    const size = this.sizeOf(block);
    return {
      id: block.id,
      type: block.type,
      phase: block.phase,
      xWorldPx: block.xWorldPx,
      yWorldPx: block.yWorldPx,
      rotationDeg: normalizeDeg(block.rotationDeg),
      topYWorldPx: block.yWorldPx - size.heightWorldPx / 2,
      linearSpeedWorldPxPerSec: Math.hypot(
        block.vxWorldPxPerSec,
        block.vyWorldPxPerSec,
      ),
      angularSpeedDegPerSec: Math.abs(block.angularDegPerSec),
    };
  }
}

function ok(): PhysicsResult {
  return { ok: true };
}

function fail(reason: PhysicsFailureReason): PhysicsResult {
  return { ok: false, reason };
}

function normalizeDeg(value: number): number {
  const normalized = ((value % 360) + 360) % 360;
  return normalized === 360 ? 0 : normalized;
}
