/**
 * Seeded block generator (D2).
 *
 * Default strategy is a seven-bag: one of each shape per bag. A deterministic
 * 32-bit PRNG (mulberry32, seeded with FNV-1a over the seed string) and a
 * Fisher–Yates shuffle make the sequence reproducible for replays and server
 * action-log checks. A same-shape boundary between bags is avoided by swapping
 * the first cell of the new bag with another cell (documented in the ADR).
 */

import type { BlockType } from '@sanmar/shared';

export const ALL_BLOCK_TYPES: readonly BlockType[] = [
  'I',
  'O',
  'T',
  'L',
  'J',
  'S',
  'Z',
];

export type BlockGeneratorMode = 'seven-bag' | 'weighted';

export type BlockGeneratorOptions = {
  mode?: BlockGeneratorMode;
  weights?: Partial<Record<BlockType, number>>;
  /** Avoid the same shape at the boundary of two seven-bags. Default true. */
  preventBoundaryRepeat?: boolean;
};

export type BlockGeneratorState = {
  mode: BlockGeneratorMode;
  seed: string;
  rngState: number;
  queue: BlockType[];
  bag: BlockType[];
  lastType: BlockType | null;
  drawCount: number;
  weights: Record<BlockType, number>;
  preventBoundaryRepeat: boolean;
};

/** FNV-1a over UTF-16 code units. Stable across browser and Node. */
export function hashSeed(seed: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < seed.length; i += 1) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

class Mulberry32 {
  private state: number;

  constructor(seed: number) {
    this.state = seed >>> 0;
  }

  next(): number {
    let a = this.state;
    a = (a + 0x6d2b79f5) | 0;
    this.state = a;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  }

  getState(): number {
    return this.state >>> 0;
  }

  setState(state: number): void {
    this.state = state >>> 0;
  }
}

const DEFAULT_WEIGHTS: Record<BlockType, number> = {
  I: 1,
  O: 1,
  T: 1,
  L: 1,
  J: 1,
  S: 1,
  Z: 1,
};

export class BlockGenerator {
  private readonly mode: BlockGeneratorMode;
  private readonly preventBoundaryRepeat: boolean;
  private readonly weights: Record<BlockType, number>;
  private readonly rng: Mulberry32;
  private queue: BlockType[] = [];
  private bag: BlockType[] = [];
  private lastType: BlockType | null = null;
  private drawCountValue = 0;
  private seedValue: string;

  constructor(seed: string, options: BlockGeneratorOptions = {}) {
    this.seedValue = seed;
    this.mode = options.mode ?? 'seven-bag';
    this.preventBoundaryRepeat = options.preventBoundaryRepeat ?? true;
    this.weights = normalizeWeights(options.weights);
    this.rng = new Mulberry32(hashSeed(seed));
  }

  get seed(): string {
    return this.seedValue;
  }

  get drawCount(): number {
    return this.drawCountValue;
  }

  next(): BlockType {
    this.ensureQueue(1);
    const type = this.queue.shift() as BlockType;
    this.drawCountValue += 1;
    this.lastType = type;
    return type;
  }

  peek(): BlockType {
    this.ensureQueue(1);
    return this.queue[0] as BlockType;
  }

  /** Preview without consuming. `peekMany(1)` equals `peek()`. */
  peekMany(count: number): BlockType[] {
    const safeCount = Math.max(0, Math.floor(count));
    this.ensureQueue(safeCount);
    return this.queue.slice(0, safeCount);
  }

  reset(seed = this.seedValue): void {
    this.seedValue = seed;
    this.rng.setState(hashSeed(seed));
    this.queue = [];
    this.bag = [];
    this.lastType = null;
    this.drawCountValue = 0;
  }

  getState(): BlockGeneratorState {
    return {
      mode: this.mode,
      seed: this.seedValue,
      rngState: this.rng.getState(),
      queue: [...this.queue],
      bag: [...this.bag],
      lastType: this.lastType,
      drawCount: this.drawCountValue,
      weights: { ...this.weights },
      preventBoundaryRepeat: this.preventBoundaryRepeat,
    };
  }

  static fromState(state: BlockGeneratorState): BlockGenerator {
    const generator = new BlockGenerator(state.seed, {
      mode: state.mode,
      weights: state.weights,
      preventBoundaryRepeat: state.preventBoundaryRepeat,
    });
    generator.rng.setState(state.rngState);
    generator.queue = [...state.queue];
    generator.bag = [...state.bag];
    generator.lastType = state.lastType;
    generator.drawCountValue = state.drawCount;
    return generator;
  }

  private ensureQueue(size: number): void {
    while (this.queue.length < size) {
      this.queue.push(this.drawOne());
    }
  }

  private drawOne(): BlockType {
    if (this.mode === 'weighted') {
      return this.drawWeighted();
    }
    return this.drawFromBag();
  }

  private drawFromBag(): BlockType {
    if (this.bag.length === 0) {
      this.bag = this.shuffle([...ALL_BLOCK_TYPES]);
      if (
        this.preventBoundaryRepeat &&
        this.lastType !== null &&
        this.bag[0] === this.lastType
      ) {
        const swapIndex = this.findDifferentIndex(this.bag, this.lastType);
        if (swapIndex > 0) {
          const first = this.bag[0] as BlockType;
          this.bag[0] = this.bag[swapIndex] as BlockType;
          this.bag[swapIndex] = first;
        }
      }
    }
    return this.bag.shift() as BlockType;
  }

  private findDifferentIndex(bag: readonly BlockType[], type: BlockType): number {
    for (let i = 1; i < bag.length; i += 1) {
      if (bag[i] !== type) return i;
    }
    return -1;
  }

  private shuffle(cells: BlockType[]): BlockType[] {
    for (let i = cells.length - 1; i > 0; i -= 1) {
      const j = Math.floor(this.rng.next() * (i + 1));
      const current = cells[i] as BlockType;
      cells[i] = cells[j] as BlockType;
      cells[j] = current;
    }
    return cells;
  }

  private drawWeighted(): BlockType {
    const total = ALL_BLOCK_TYPES.reduce(
      (sum, type) => sum + this.weights[type],
      0,
    );
    if (total <= 0) return 'O';

    let roll = this.rng.next() * total;
    for (const type of ALL_BLOCK_TYPES) {
      roll -= this.weights[type];
      if (roll < 0) return type;
    }
    const fallback = [...ALL_BLOCK_TYPES]
      .reverse()
      .find((type) => this.weights[type] > 0);
    return fallback ?? 'O';
  }
}

function normalizeWeights(
  weights: Partial<Record<BlockType, number>> | undefined,
): Record<BlockType, number> {
  const normalized = { ...DEFAULT_WEIGHTS };
  if (!weights) return normalized;
  for (const type of ALL_BLOCK_TYPES) {
    const value = weights[type];
    if (value !== undefined) {
      if (!Number.isFinite(value) || value < 0) {
        throw new RangeError(`weight for ${type} must be a finite non-negative number`);
      }
      normalized[type] = value;
    }
  }
  return normalized;
}
