/**
 * D2 gameplay rules.
 *
 * Pure, deterministic rules that turn physics snapshots into tower state:
 * valid structure (connected to the foundation), height in virtual metres,
 * stability, collapse, and effect limits. No Phaser/Matter/DOM imports.
 */

import {
  STANDARD_RULESET,
  getShapeWorldSize,
  type BlockType,
  type ContactEdge,
  type PhysicsBlock,
} from '@sanmar/shared';

export const FOUNDATION_ENTITY_ID = 'foundation' as const;

export type GameplayEffectStacking = 'replace' | 'ignore' | 'stack';

export type GameRulesConfig = {
  /** Board horizontal bounds in world pixels. */
  boardLeftWorldPx: number;
  boardRightWorldPx: number;
  /** Fixed foundation top edge in world pixels (Y grows down). */
  foundationTopY: number;

  worldPxPerMeter: number;
  cellSizeWorldPx: number;
  chunkHeightM: number;
  maxHeightM: number;
  maxBlocksPerTower: number;

  /** Simulation step owned by D2. */
  fixedStepMs: number;
  maxCatchUpSteps: number;
  /** Give up waiting for a settling tower after this many ms. */
  settleTimeoutMs: number;
  /** Small pause between "all blocks settled" and spawning the next block. */
  postSettleDelayMs: number;

  settleLinearSpeedThreshold: number;
  settleAngularSpeedThreshold: number;
  settleDurationMs: number;

  /** Current height drop that counts as a collapse, in virtual metres. */
  collapseDropM: number;

  /** Space reserved above the tower when spawning the next aiming block. */
  spawnClearanceWorldPx: number;
  /** Extra horizontal tolerance before a block is considered outside the board. */
  blockOutOfBoundsMarginWorldPx: number;

  effect: {
    minMagnitude: number;
    maxMagnitude: number;
    minDurationMs: number;
    maxDurationMs: number;
    maxActiveEffects: number;
    maxActivePerKind: number;
    stacking: GameplayEffectStacking;
  };
};

export const DEFAULT_GAME_RULES_CONFIG: GameRulesConfig = {
  boardLeftWorldPx: 0,
  boardRightWorldPx: 400,
  foundationTopY: 600,

  worldPxPerMeter: STANDARD_RULESET.config.worldPxPerMeter,
  cellSizeWorldPx: STANDARD_RULESET.config.cellSizeWorldPx,
  chunkHeightM: STANDARD_RULESET.config.chunkHeightM,
  maxHeightM: STANDARD_RULESET.config.maxHeightM,
  maxBlocksPerTower: STANDARD_RULESET.config.maxBlocksPerTower,

  fixedStepMs: 1000 / 60,
  maxCatchUpSteps: 5,
  settleTimeoutMs: 3_000,
  postSettleDelayMs: 120,

  settleLinearSpeedThreshold: 4,
  settleAngularSpeedThreshold: 5,
  settleDurationMs: 450,

  collapseDropM: 1.5,

  spawnClearanceWorldPx: 120,
  blockOutOfBoundsMarginWorldPx: 0,

  effect: {
    minMagnitude: 0.25,
    maxMagnitude: 1,
    minDurationMs: 3_000,
    maxDurationMs: 8_000,
    maxActiveEffects: 8,
    maxActivePerKind: 2,
    stacking: 'replace',
  },
};

export type GameRulesOverrides = Partial<
  Omit<GameRulesConfig, 'effect'>
> & {
  effect?: Partial<GameRulesConfig['effect']>;
};

export type TowerMeasurements = {
  currentHeightM: number;
  highestTopYWorldPx: number | null;
  validBlocks: readonly PhysicsBlock[];
  validBlockIds: ReadonlySet<string>;
  detachedBlockIds: readonly string[];
};

export type CollapseClassification = {
  collapsed: boolean;
  dropM: number;
};

function assertFinitePositive(name: string, value: number): void {
  if (!Number.isFinite(value) || value <= 0) {
    throw new RangeError(`${name} must be a finite positive number`);
  }
}

function assertFiniteNonNegative(name: string, value: number): void {
  if (!Number.isFinite(value) || value < 0) {
    throw new RangeError(`${name} must be a finite non-negative number`);
  }
}

/**
 * D2 owns the rules, not the physics. The class is intentionally injectable so
 * tests and event rulesets can use a different configuration without touching
 * module internals.
 */
export class GameRules {
  readonly config: GameRulesConfig;

  constructor(overrides: GameRulesOverrides = {}) {
    const { effect, ...rest } = overrides;
    this.config = {
      ...DEFAULT_GAME_RULES_CONFIG,
      ...rest,
      effect: {
        ...DEFAULT_GAME_RULES_CONFIG.effect,
        ...effect,
      },
    };
    this.validateConfig();
  }

  private validateConfig(): void {
    const c = this.config;
    if (c.boardRightWorldPx <= c.boardLeftWorldPx) {
      throw new RangeError('boardRightWorldPx must be greater than boardLeftWorldPx');
    }
    assertFinitePositive('worldPxPerMeter', c.worldPxPerMeter);
    assertFinitePositive('cellSizeWorldPx', c.cellSizeWorldPx);
    assertFinitePositive('chunkHeightM', c.chunkHeightM);
    assertFinitePositive('maxHeightM', c.maxHeightM);
    assertFinitePositive('fixedStepMs', c.fixedStepMs);
    assertFinitePositive('effect.minDurationMs', c.effect.minDurationMs);
    assertFinitePositive('effect.maxDurationMs', c.effect.maxDurationMs);
    if (c.effect.maxDurationMs < c.effect.minDurationMs) {
      throw new RangeError('effect.maxDurationMs must be >= effect.minDurationMs');
    }
    if (c.effect.maxMagnitude < c.effect.minMagnitude) {
      throw new RangeError('effect.maxMagnitude must be >= effect.minMagnitude');
    }
    assertFiniteNonNegative('foundationTopY', c.foundationTopY);
    assertFiniteNonNegative('collapseDropM', c.collapseDropM);
    assertFiniteNonNegative('spawnClearanceWorldPx', c.spawnClearanceWorldPx);
  }

  get foundationTopY(): number {
    return this.config.foundationTopY;
  }

  get boardCenterXWorldPx(): number {
    return (
      (this.config.boardLeftWorldPx + this.config.boardRightWorldPx) / 2
    );
  }

  heightMFromTopY(topYWorldPx: number): number {
    if (!Number.isFinite(topYWorldPx)) return 0;
    const raw =
      (this.config.foundationTopY - topYWorldPx) / this.config.worldPxPerMeter;
    return Math.min(this.config.maxHeightM, Math.max(0, raw));
  }

  topYFromHeightM(heightM: number): number {
    const clamped = Math.min(this.config.maxHeightM, Math.max(0, heightM));
    return this.config.foundationTopY - clamped * this.config.worldPxPerMeter;
  }

  blockWorldSize(
    type: BlockType,
    rotationDeg: number,
  ): { widthWorldPx: number; heightWorldPx: number } {
    return getShapeWorldSize(type, rotationDeg, this.config.cellSizeWorldPx);
  }

  isBlockInsideBoard(block: PhysicsBlock): boolean {
    if (!Number.isFinite(block.xWorldPx)) return false;
    const size = this.blockWorldSize(block.type, block.rotationDeg);
    const margin = this.config.blockOutOfBoundsMarginWorldPx;
    const left = block.xWorldPx - size.widthWorldPx / 2;
    const right = block.xWorldPx + size.widthWorldPx / 2;
    return (
      right >= this.config.boardLeftWorldPx - margin &&
      left <= this.config.boardRightWorldPx + margin
    );
  }

  isBlockStable(block: PhysicsBlock): boolean {
    return (
      block.phase === 'settled' &&
      Number.isFinite(block.topYWorldPx) &&
      block.linearSpeedWorldPxPerSec <= this.config.settleLinearSpeedThreshold &&
      block.angularSpeedDegPerSec <= this.config.settleAngularSpeedThreshold
    );
  }

  /**
   * Breadth-first search over the D1 contact graph. Only entities reachable
   * from `foundation` are structurally relevant; a block that is merely near
   * the tower but no longer touching it must not add score.
   */
  connectedBlockIds(
    blocks: readonly PhysicsBlock[],
    contactEdges: readonly ContactEdge[],
  ): Set<string> {
    const known = new Set(blocks.map((block) => block.id));
    const adjacency = new Map<string, Set<string>>();
    const link = (a: string, b: string): void => {
      const currentA = adjacency.get(a) ?? new Set<string>();
      currentA.add(b);
      adjacency.set(a, currentA);
      const currentB = adjacency.get(b) ?? new Set<string>();
      currentB.add(a);
      adjacency.set(b, currentB);
    };

    for (const edge of contactEdges) {
      if (edge.a === edge.b) continue;
      if (edge.a === FOUNDATION_ENTITY_ID) {
        if (known.has(edge.b)) link(edge.a, edge.b);
      } else if (edge.b === FOUNDATION_ENTITY_ID) {
        if (known.has(edge.a)) link(edge.a, edge.b);
      } else if (known.has(edge.a) && known.has(edge.b)) {
        link(edge.a, edge.b);
      }
    }

    const visited = new Set<string>();
    const queue: string[] = [FOUNDATION_ENTITY_ID];
    while (queue.length > 0) {
      const current = queue.shift() as string;
      if (visited.has(current)) continue;
      visited.add(current);
      for (const next of adjacency.get(current) ?? []) {
        if (!visited.has(next)) queue.push(next);
      }
    }
    visited.delete(FOUNDATION_ENTITY_ID);
    return visited;
  }

  computeTowerMeasurements(
    blocks: readonly PhysicsBlock[],
    contactEdges: readonly ContactEdge[],
  ): TowerMeasurements {
    const eligible = blocks.filter((block) => this.isBlockStable(block) && this.isBlockInsideBoard(block));
    const connected = this.connectedBlockIds(eligible, contactEdges);
    const validBlocks: PhysicsBlock[] = [];

    for (const block of eligible) {
      if (!connected.has(block.id)) continue;
      validBlocks.push(block);
    }

    if (validBlocks.length > this.config.maxBlocksPerTower) {
      validBlocks.length = this.config.maxBlocksPerTower;
    }

    let highestTopYWorldPx: number | null = null;
    for (const block of validBlocks) {
      if (
        highestTopYWorldPx === null ||
        block.topYWorldPx < highestTopYWorldPx
      ) {
        highestTopYWorldPx = block.topYWorldPx;
      }
    }

    const currentHeightM =
      highestTopYWorldPx === null ? 0 : this.heightMFromTopY(highestTopYWorldPx);
    const validBlockIds = new Set(validBlocks.map((block) => block.id));

    const detachedBlockIds = blocks
      .filter(
        (block) =>
          block.phase === 'settled' &&
          !validBlockIds.has(block.id) &&
          Number.isFinite(block.topYWorldPx),
      )
      .map((block) => block.id);

    return {
      currentHeightM,
      highestTopYWorldPx,
      validBlocks,
      validBlockIds,
      detachedBlockIds,
    };
  }

  classifyCollapse(previousHeightM: number, currentHeightM: number): CollapseClassification {
    const previous = Number.isFinite(previousHeightM)
      ? Math.max(0, previousHeightM)
      : 0;
    const current = Number.isFinite(currentHeightM)
      ? Math.max(0, currentHeightM)
      : 0;
    const dropM = Math.max(0, previous - current);
    if (previous > 0 && current <= 0) {
      return { collapsed: true, dropM };
    }
    return { collapsed: dropM >= this.config.collapseDropM, dropM };
  }

  isHeightPlausible(heightM: number): boolean {
    return (
      Number.isFinite(heightM) &&
      heightM >= 0 &&
      heightM <= this.config.maxHeightM
    );
  }

  clampMagnitude(value: number): number {
    if (!Number.isFinite(value)) return this.config.effect.minMagnitude;
    return Math.min(
      this.config.effect.maxMagnitude,
      Math.max(this.config.effect.minMagnitude, value),
    );
  }

  clampEffectDuration(durationMs: number): number {
    if (!Number.isFinite(durationMs)) return this.config.effect.minDurationMs;
    return Math.min(
      this.config.effect.maxDurationMs,
      Math.max(this.config.effect.minDurationMs, durationMs),
    );
  }
}

export function createGameRules(overrides: GameRulesOverrides = {}): GameRules {
  return new GameRules(overrides);
}
