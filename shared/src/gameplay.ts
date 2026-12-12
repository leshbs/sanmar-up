/**
 * D1 ↔ D2 ↔ D3 gameplay contract (KONTRAK §5).
 *
 * These types are shared by the client gameplay modules (D2), the physics
 * adapter (D1), and the UI (D3). They intentionally do not import Phaser,
 * Matter.js, or DOM APIs.
 */

import type { BlockType, TowerSnapshotInput } from './types.js';

/* ------------------------------------------------------------------ */
/* Shape geometry (single source of truth for collider + preview)      */
/* ------------------------------------------------------------------ */

/** Local cell coordinates, Y-down, one unit per cell. */
export const SHAPE_CELLS: Readonly<
  Record<BlockType, readonly (readonly [number, number])[]>
> = {
  I: [
    [0, 0],
    [1, 0],
    [2, 0],
    [3, 0],
  ],
  O: [
    [0, 0],
    [1, 0],
    [0, 1],
    [1, 1],
  ],
  T: [
    [0, 0],
    [1, 0],
    [2, 0],
    [1, 1],
  ],
  L: [
    [0, 0],
    [0, 1],
    [1, 1],
    [2, 1],
  ],
  J: [
    [2, 0],
    [0, 1],
    [1, 1],
    [2, 1],
  ],
  S: [
    [1, 0],
    [2, 0],
    [0, 1],
    [1, 1],
  ],
  Z: [
    [0, 0],
    [1, 0],
    [1, 1],
    [2, 1],
  ],
};

export type ShapeBounds = {
  minCol: number;
  maxCol: number;
  minRow: number;
  maxRow: number;
  widthCells: number;
  heightCells: number;
  /** Geometric centre in cell units, measured from the local origin. */
  centerCol: number;
  centerRow: number;
};

export function getShapeBounds(type: BlockType): ShapeBounds {
  const cells = SHAPE_CELLS[type];
  let minCol = Number.POSITIVE_INFINITY;
  let maxCol = Number.NEGATIVE_INFINITY;
  let minRow = Number.POSITIVE_INFINITY;
  let maxRow = Number.NEGATIVE_INFINITY;

  for (const [col, row] of cells) {
    if (col < minCol) minCol = col;
    if (col > maxCol) maxCol = col;
    if (row < minRow) minRow = row;
    if (row > maxRow) maxRow = row;
  }

  return {
    minCol,
    maxCol,
    minRow,
    maxRow,
    widthCells: maxCol - minCol + 1,
    heightCells: maxRow - minRow + 1,
    centerCol: (minCol + maxCol + 1) / 2,
    centerRow: (minRow + maxRow + 1) / 2,
  };
}

/**
 * Rotate cell coordinates clockwise around the local origin and normalise the
 * result back to a positive grid. Useful for previews; colliders should use the
 * same source cells.
 */
export function rotateCellsClockwise(
  cells: readonly (readonly [number, number])[],
): readonly (readonly [number, number])[] {
  const rotated = cells.map(([col, row]) => [-row, col] as const);
  let minCol = Number.POSITIVE_INFINITY;
  let minRow = Number.POSITIVE_INFINITY;
  for (const [col, row] of rotated) {
    if (col < minCol) minCol = col;
    if (row < minRow) minRow = row;
  }
  return rotated.map(([col, row]) => [col - minCol, row - minRow] as const);
}

/**
 * Axis-aligned bounding-box size of a shape at an arbitrary clockwise rotation.
 * For 90° multiples this is exact; for free angles after a drop it is the AABB
 * of the rotated original bounding box, which is enough for rendering culling
 * and snapshot intersection estimates.
 */
export function getShapeRotatedSizeCells(
  type: BlockType,
  rotationDeg: number,
): { widthCells: number; heightCells: number } {
  const bounds = getShapeBounds(type);
  const radians = (rotationDeg * Math.PI) / 180;
  const cos = Math.abs(Math.cos(radians));
  const sin = Math.abs(Math.sin(radians));
  return {
    widthCells: bounds.widthCells * cos + bounds.heightCells * sin,
    heightCells: bounds.widthCells * sin + bounds.heightCells * cos,
  };
}

export function getShapeWorldSize(
  type: BlockType,
  rotationDeg: number,
  cellSizeWorldPx: number,
): { widthWorldPx: number; heightWorldPx: number } {
  const size = getShapeRotatedSizeCells(type, rotationDeg);
  return {
    widthWorldPx: size.widthCells * cellSizeWorldPx,
    heightWorldPx: size.heightCells * cellSizeWorldPx,
  };
}

/* ------------------------------------------------------------------ */
/* Physics port (D1)                                                   */
/* ------------------------------------------------------------------ */

export type BlockPhase = 'aiming' | 'falling' | 'settled' | 'removed';

export type PhysicsBlock = {
  id: string;
  type: BlockType;
  phase: BlockPhase;
  xWorldPx: number;
  yWorldPx: number;
  rotationDeg: number;
  /** Top edge of the combined collider in the current orientation. */
  topYWorldPx: number;
  linearSpeedWorldPxPerSec: number;
  angularSpeedDegPerSec: number;
};

export type PhysicsFailureReason =
  | 'INVALID_STATE'
  | 'OUT_OF_BOUNDS'
  | 'OVERLAP'
  | 'NOT_FOUND';

export type PhysicsResult =
  | { ok: true }
  | { ok: false; reason: PhysicsFailureReason };

export type ContactEdge = { a: string; b: string };

export interface PhysicsPort {
  createAimingBlock(
    id: string,
    type: BlockType,
    xWorldPx: number,
    yWorldPx: number,
  ): PhysicsResult;
  moveAimingBlock(id: string, xWorldPx: number): PhysicsResult;
  rotateClockwise90(id: string): PhysicsResult;
  drop(id: string): PhysicsResult;
  step(fixedDeltaMs: number): void;
  getBlocks(): readonly PhysicsBlock[];
  getContactEdges(): readonly ContactEdge[];
  removeBlocks(ids: readonly string[]): void;
  reset(): void;
}

/**
 * Optional capability implemented by a physics adapter that can apply
 * server-authorized modifiers. D2 checks for it at runtime so the base
 * `PhysicsPort` stays small and fake physics can implement it independently.
 */
export interface PhysicsModifierPort {
  setGravityMultiplier(multiplier: number): void;
  applyImpulseToBlocks(
    ids: readonly string[],
    impulse: {
      xWorldPxPerSec: number;
      yWorldPxPerSec: number;
      angularDegPerSec?: number;
    },
  ): PhysicsResult;
  setStabilityMultiplier?(multiplier: number): void;
}

export function isPhysicsModifierPort(value: unknown): value is PhysicsModifierPort {
  if (typeof value !== 'object' || value === null) return false;
  const candidate = value as Partial<PhysicsModifierPort>;
  return (
    typeof candidate.setGravityMultiplier === 'function' &&
    typeof candidate.applyImpulseToBlocks === 'function'
  );
}

/* ------------------------------------------------------------------ */
/* Gameplay port (D2)                                                  */
/* ------------------------------------------------------------------ */

export type GameplayState =
  | 'ready'
  | 'aiming'
  | 'falling'
  | 'settling'
  | 'rebuilding'
  | 'gameover'
  | 'paused';

export type TowerView = {
  state: GameplayState;
  livesRemaining: number;
  currentHeightM: number;
  localPersonalBestM: number;
  verifiedPersonalBestM: number | null;
  activeBlock: PhysicsBlock | null;
  nextBlock: BlockType;
  blockCount: number;
  activeChunkIndex: number | null;
};

/**
 * Contract §5: only effects authored/authorised by the server are accepted.
 *
 * `parameters` is the generic contract shape; D5's `ChallengeEffectDto` carries
 * `magnitude` at the top level, so both are accepted. `startsAt` is optional
 * because D5 sets it when the target acknowledges the challenge.
 */
export type AuthorizedEffect = {
  effectId: string;
  kind: string;
  parameters?: unknown;
  magnitude?: number;
  durationMs: number;
  expiresAt: string;
  startsAt?: string | null;
};

export type EffectResult =
  | 'APPLIED'
  | 'ALREADY_APPLIED'
  | 'EXPIRED'
  | 'INVALID_STATE'
  | 'UNSUPPORTED';

export interface GameplayPort {
  getView(): TowerView;
  moveTo(xWorldPx: number): PhysicsResult;
  rotate(): PhysicsResult;
  drop(): PhysicsResult;
  pause(): void;
  resume(): void;
  rebuild(): void;
  getSnapshotInput(): TowerSnapshotInput;
  applyAuthorizedEffect(effect: AuthorizedEffect): EffectResult;
  subscribe(listener: (view: TowerView) => void): () => void;
}
