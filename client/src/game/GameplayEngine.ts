/**
 * D2 gameplay facade.
 *
 * Owns the gameplay state machine and consumes D1's `PhysicsPort`. It never
 * touches Matter.js directly, never submits scores, and never decides server
 * verification. D3 talks to this class through `GameplayPort`.
 */

import {
  CHALLENGE_EFFECT_KINDS,
  isPhysicsModifierPort,
  type AuthorizedEffect,
  type BlockType,
  type EffectResult,
  type GameplayPort,
  type GameplayState,
  type PhysicsBlock,
  type PhysicsFailureReason,
  type PhysicsPort,
  type PhysicsResult,
  type TowerSnapshotInput,
  type TowerView,
} from '@sanmar/shared';
import { Tower, type TowerUpdate } from './entities/Tower.js';
import {
  GameRules,
  type GameplayEffectStacking,
} from './rules/GameRules.js';
import {
  BlockGenerator,
  type BlockGeneratorState,
} from './systems/BlockGenerator.js';
import { ChunkManager } from './systems/ChunkManager.js';
import { ScoreSystem, type ScoreState } from './systems/ScoreSystem.js';
import {
  CameraManager,
  type CameraViewport,
} from './camera/CameraManager.js';

export type GameplayFailure =
  | PhysicsFailureReason
  | 'SETTLE_TIMEOUT'
  | 'COLLAPSE';

export type ActiveGameplayEffect = {
  effectId: string;
  kind: string;
  magnitude: number;
  durationMs: number;
  appliedAtMs: number;
  expiresAtMs: number;
};

export type GameplayEffectState = {
  active: readonly ActiveGameplayEffect[];
  shieldExpiresAt: string | null;
  simulationTimeScale: number;
  gravityMultiplier: number;
  stabilityMultiplier: number;
};

export type GameplayEngineOptions = {
  physics: PhysicsPort;
  rules?: GameRules;
  seed: string;
  rulesetId: string;
  rulesetVersion: string;
  generator?: BlockGenerator;
  localPersonalBestM?: number;
  verifiedPersonalBestM?: number | null;
  now?: () => number;
  camera?: CameraManager;
  chunkManager?: ChunkManager;
  maxSpawnAttempts?: number;
};

type InternalEffect = ActiveGameplayEffect & {
  cleanup: () => void;
};

type NonPausedState = Exclude<GameplayState, 'paused'>;

type DepartingBlock = { block: PhysicsBlock; elapsedMs: number };
const DEPARTURE_DURATION_MS = 500;

const CHALLENGE_KINDS: ReadonlySet<string> = new Set(CHALLENGE_EFFECT_KINDS);
/** A body is lost once its top passes this distance below the foundation. */
const FALL_DEPTH_WORLD_PX = 300;

export class GameplayEngine implements GameplayPort {
  readonly rules: GameRules;
  readonly tower: Tower;
  readonly score: ScoreSystem;
  readonly chunkManager: ChunkManager;
  readonly camera: CameraManager;
  readonly generator: BlockGenerator;
  readonly rulesetId: string;
  readonly rulesetVersion: string;

  private readonly physics: PhysicsPort;
  private readonly now: () => number;
  private readonly maxSpawnAttempts: number;
  private readonly listeners = new Set<(view: TowerView) => void>();
  private readonly activeEffects = new Map<string, InternalEffect>();
  private readonly seenEffectIds = new Set<string>();
  private departingBlocks: DepartingBlock[] = [];
  private activeBlockExited = false;
  private readonly seed: string;

  private stateValue: GameplayState = 'aiming';
  private livesRemaining = 3;
  private gameOverResumeState: NonPausedState | null = null;
  private resumeState: NonPausedState | null = null;
  private activeBlockId: string | null = null;
  private pendingBlockType: BlockType | null = null;
  private blockSeq = 0;
  private clientRevisionValue = 1;
  private accumulatorMs = 0;
  private settleTimerMs = 0;
  private dropElapsedMs = 0;
  private effectSeq = 0;
  private simulationTimeScaleValue = 1;
  private gravityMultiplierValue = 1;
  private stabilityMultiplierValue = 1;
  private shieldExpiresAtMs: number | null = null;
  private lastFailureValue: GameplayFailure | null = null;

  constructor(options: GameplayEngineOptions) {
    this.physics = options.physics;
    this.rules = options.rules ?? new GameRules();
    this.seed = options.seed;
    this.rulesetId = options.rulesetId;
    this.rulesetVersion = options.rulesetVersion;
    this.now = options.now ?? (() => Date.now());
    this.maxSpawnAttempts = Math.max(1, options.maxSpawnAttempts ?? 12);
    this.generator =
      options.generator ??
      new BlockGenerator(options.seed);
    this.tower = new Tower(this.rules);
    this.score = new ScoreSystem(this.rules, {
      localPersonalBestM: options.localPersonalBestM,
      verifiedPersonalBestM: options.verifiedPersonalBestM,
      now: this.now,
    });
    this.chunkManager = options.chunkManager ?? new ChunkManager(this.rules);
    this.camera = options.camera ?? new CameraManager(this.rules);

    this.stateValue = 'aiming';
    if (!this.spawnNextBlock()) {
      this.stateValue = 'ready';
    }
  }

  /* ---------------------------------------------------------------- */
  /* GameplayPort                                                      */
  /* ---------------------------------------------------------------- */

  getView(): TowerView {
    this.expireEffects(this.now());
    const score = this.score.getState();
    return {
      state: this.stateValue,
      livesRemaining: this.livesRemaining,
      currentHeightM: score.currentHeightM,
      localPersonalBestM: score.localPersonalBestM,
      verifiedPersonalBestM: score.verifiedPersonalBestM,
      activeBlock: this.getActiveBlock(),
      nextBlock: this.generator.peek(),
      blockCount: this.tower.blockCount,
      activeChunkIndex: this.chunkManager.getActiveChunkIndex(
        score.currentHeightM,
      ),
    };
  }

  moveTo(xWorldPx: number): PhysicsResult {
    if (this.stateValue !== 'aiming' || this.activeBlockId === null) {
      return fail('INVALID_STATE');
    }
    const result = this.physics.moveAimingBlock(
      this.activeBlockId,
      xWorldPx,
    );
    if (result.ok) this.notify();
    return result;
  }

  rotate(): PhysicsResult {
    if (this.stateValue !== 'aiming' || this.activeBlockId === null) {
      return fail('INVALID_STATE');
    }
    const result = this.physics.rotateClockwise90(this.activeBlockId);
    if (result.ok) this.notify();
    return result;
  }

  drop(): PhysicsResult {
    if (this.stateValue !== 'aiming' || this.activeBlockId === null) {
      return fail('INVALID_STATE');
    }
    const result = this.physics.drop(this.activeBlockId);
    if (!result.ok) return result;

    this.stateValue = 'falling';
    this.dropElapsedMs = 0;
    this.settleTimerMs = 0;
    this.lastFailureValue = null;
    this.notify();
    return result;
  }

  pause(): void {
    if (this.stateValue === 'paused' || this.stateValue === 'gameover') return;
    this.resumeState = this.stateValue;
    this.stateValue = 'paused';
    this.notify();
  }

  resume(): void {
    if (this.stateValue !== 'paused') return;
    this.stateValue = this.resumeState ?? 'aiming';
    this.resumeState = null;
    this.notify();
  }

  rebuild(): void {
    if (this.stateValue === 'gameover') return;
    if (this.stateValue === 'paused') {
      this.stateValue = this.resumeState ?? 'rebuilding';
      this.resumeState = null;
    }

    const toRemove = new Set<string>(this.tower.detachedBlockIds);
    if (this.activeBlockId !== null) toRemove.add(this.activeBlockId);
    if (toRemove.size > 0) this.physics.removeBlocks([...toRemove]);

    this.activeBlockId = null;
    this.settleTimerMs = 0;
    this.dropElapsedMs = 0;

    if (!this.tower.hasValidStructure) {
      this.physics.reset();
      this.tower.resetStructure();
      this.score.setCurrentHeight(0);
      this.clientRevisionValue += 1;
    }

    this.stateValue = 'aiming';
    if (!this.spawnNextBlock()) this.stateValue = 'ready';
    this.notify();
  }

  getSnapshotInput(): TowerSnapshotInput {
    return this.tower.buildSnapshotInput(
      this.chunkManager,
      this.rulesetId,
      this.rulesetVersion,
      this.clientRevisionValue,
    );
  }

  applyAuthorizedEffect(effect: AuthorizedEffect): EffectResult {
    const now = this.now();
    this.expireEffects(now);

    const expiresAtMs = Date.parse(effect.expiresAt);
    if (!Number.isFinite(expiresAtMs) || expiresAtMs <= now) {
      return 'EXPIRED';
    }
    if (this.seenEffectIds.has(effect.effectId)) {
      return 'ALREADY_APPLIED';
    }

    const kind = effect.kind;
    // A rejected effect must not evict an active effect when the limit is full.
    if (!this.supportsEffect(kind)) return 'UNSUPPORTED';
    if (
      this.shieldExpiresAtMs !== null &&
      now < this.shieldExpiresAtMs &&
      CHALLENGE_KINDS.has(kind)
    ) {
      this.shieldExpiresAtMs = null;
      this.seenEffectIds.add(effect.effectId);
      this.notify();
      return 'ALREADY_APPLIED';
    }

    const magnitude = this.rules.clampMagnitude(readMagnitude(effect, 1));
    const requestedDuration = Math.max(1, effect.durationMs);
    const durationMs = Math.max(
      1,
      Math.min(
        this.rules.clampEffectDuration(requestedDuration),
        expiresAtMs - now,
      ),
    );
    const effectiveExpiresAtMs = Math.min(expiresAtMs, now + durationMs);

    const stacking = this.rules.config.effect.stacking;
    const family = effectFamily(kind);
    const sameKind = [...this.activeEffects.values()]
      .filter((active) => effectFamily(active.kind) === family)
      .sort((a, b) => a.appliedAtMs - b.appliedAtMs);

    if (sameKind.length > 0) {
      if (stacking === 'ignore') return 'ALREADY_APPLIED';
      if (stacking === 'replace') {
        for (const active of sameKind) this.removeEffect(active.effectId);
      } else if (
        sameKind.length >= this.rules.config.effect.maxActivePerKind
      ) {
        const oldest = sameKind[0];
        if (oldest) this.removeEffect(oldest.effectId);
      }
    }

    while (
      this.activeEffects.size >= this.rules.config.effect.maxActiveEffects
    ) {
      const oldest = [...this.activeEffects.values()].sort(
        (a, b) => a.appliedAtMs - b.appliedAtMs,
      )[0];
      if (!oldest) break;
      this.removeEffect(oldest.effectId);
    }

    const applied = this.applyEffectKind(
      kind,
      magnitude,
      effectiveExpiresAtMs,
      effect.parameters,
    );
    if (applied.result !== 'APPLIED') return applied.result;

    this.activeEffects.set(effect.effectId, {
      effectId: effect.effectId,
      kind,
      magnitude,
      durationMs,
      appliedAtMs: now,
      expiresAtMs: effectiveExpiresAtMs,
      cleanup: applied.cleanup,
    });
    this.seenEffectIds.add(effect.effectId);
    this.notify();
    return 'APPLIED';
  }

  subscribe(listener: (view: TowerView) => void): () => void {
    this.listeners.add(listener);
    listener(this.getView());
    return () => {
      this.listeners.delete(listener);
    };
  }

  /* ---------------------------------------------------------------- */
  /* Simulation tick (D2 owns the fixed step; D1 only steps)           */
  /* ---------------------------------------------------------------- */

  tick(deltaMs: number): void {
    if (this.stateValue === 'paused' || this.stateValue === 'gameover') {
      this.expireEffects(this.now());
      return;
    }
    if (!Number.isFinite(deltaMs) || deltaMs <= 0) {
      this.expireEffects(this.now());
      return;
    }

    this.accumulatorMs += deltaMs * this.simulationTimeScaleValue;
    const stepMs = this.rules.config.fixedStepMs;
    let steps = 0;
    while (
      this.accumulatorMs >= stepMs &&
      steps < this.rules.config.maxCatchUpSteps
    ) {
      this.physics.step(stepMs);
      this.accumulatorMs -= stepMs;
      steps += 1;
    }
    if (steps >= this.rules.config.maxCatchUpSteps) {
      this.accumulatorMs = 0;
    }

    this.expireEffects(this.now());

    this.departingBlocks = this.departingBlocks
      .map((entry) => ({ ...entry, elapsedMs: entry.elapsedMs + deltaMs }))
      .filter((entry) => entry.elapsedMs < DEPARTURE_DURATION_MS);
    const afterStep = this.physics.getBlocks();
    let lostBlock = false;
    for (const block of afterStep) {
      // A block is lost only when its entire collider has fallen below the
      // fixed world boundary, independent of camera movement or instability.
      if (block.phase === 'aiming' || block.phase === 'removed' || block.topYWorldPx <= this.rules.config.foundationTopY + FALL_DEPTH_WORLD_PX) continue;
      lostBlock = true;
      this.physics.removeBlocks([block.id]);
      if (block.id === this.activeBlockId) this.activeBlockExited = true;
    }

    const previousSnapshot = JSON.stringify(this.getSnapshotInput());
    const update = this.updateTower();
    if (JSON.stringify(this.getSnapshotInput()) !== previousSnapshot) {
      this.clientRevisionValue += 1;
    }
    const physicalTop = this.getConnectedTowerTop();
    this.camera.update(
      deltaMs,
      physicalTop,
      physicalTop !== null,
    );
    if (lostBlock) {
      this.livesRemaining = Math.max(0, this.livesRemaining - 1);
      if (this.livesRemaining === 0) {
        if (this.activeBlockId && !this.findBlock(this.activeBlockId)) this.activeBlockId = null;
        this.gameOverResumeState = this.activeBlockId === null ? 'ready' : this.stateValue as NonPausedState;
        this.stateValue = 'gameover';
        this.notify();
        return;
      }
    }
    this.advanceState(deltaMs, update);
    this.notify();
  }

  /* ---------------------------------------------------------------- */
  /* Extras for D3 (not part of the minimal GameplayPort)              */
  /* ---------------------------------------------------------------- */

  getRenderBlocks(): readonly PhysicsBlock[] {
    return this.physics.getBlocks();
  }

  getDepartingBlocks(): readonly (PhysicsBlock & { opacity: number })[] {
    return this.departingBlocks.map(({ block, elapsedMs }) => ({
      ...block,
      xWorldPx: Math.max(this.rules.config.boardLeftWorldPx + 10, Math.min(this.rules.config.boardRightWorldPx - 10, block.xWorldPx)),
      yWorldPx: block.yWorldPx + 40 * elapsedMs / DEPARTURE_DURATION_MS,
      opacity: 1 - elapsedMs / DEPARTURE_DURATION_MS,
    }));
  }

  getVisibleRenderBlocks(paddingWorldPx = 0): readonly PhysicsBlock[] {
    return this.camera.getVisibleBlocks(
      this.physics.getBlocks(),
      paddingWorldPx,
    );
  }

  getCameraViewport(): CameraViewport {
    return this.camera.viewport;
  }

  getScoreState(): ScoreState {
    return this.score.getState();
  }

  getEffectState(): GameplayEffectState {
    this.expireEffects(this.now());
    return {
      active: [...this.activeEffects.values()].map((effect) => ({
        effectId: effect.effectId,
        kind: effect.kind,
        magnitude: effect.magnitude,
        durationMs: effect.durationMs,
        appliedAtMs: effect.appliedAtMs,
        expiresAtMs: effect.expiresAtMs,
      })),
      shieldExpiresAt:
        this.shieldExpiresAtMs === null
          ? null
          : new Date(this.shieldExpiresAtMs).toISOString(),
      simulationTimeScale: this.simulationTimeScaleValue,
      gravityMultiplier: this.gravityMultiplierValue,
      stabilityMultiplier: this.stabilityMultiplierValue,
    };
  }

  hasEffect(kind: string): boolean {
    this.expireEffects(this.now());
    if (kind === 'shield') {
      return (
        this.shieldExpiresAtMs !== null &&
        this.now() < this.shieldExpiresAtMs
      );
    }
    return [...this.activeEffects.values()].some(
      (effect) => effect.kind === kind,
    );
  }

/**
   * Whether this engine can act on `kind`. Lets a caller hide or explain a
   * power-up whose gameplay is not mapped yet instead of applying a no-op.
   */
  supportsEffectKind(kind: string): boolean {
    return supportedEffectKinds().includes(kind);
  }

  activateShield(durationMs: number): EffectResult {
    const now = this.now();
    const safeDuration = Math.max(1, durationMs);
    this.effectSeq += 1;
    return this.applyAuthorizedEffect({
      effectId: `shield_${this.effectSeq}`,
      kind: 'shield',
      parameters: {},
      durationMs: safeDuration,
      expiresAt: new Date(now + safeDuration).toISOString(),
    });
  }

  getGeneratorState(): BlockGeneratorState {
    return this.generator.getState();
  }

  getLastFailure(): GameplayFailure | null {
    return this.lastFailureValue;
  }

  get activeBlockIdValue(): string | null {
    return this.activeBlockId;
  }

  get clientRevision(): number {
    return this.clientRevisionValue;
  }

  /** Caller must first validate the quiz result with the server; local state is not proof. */
  continueAfterQuiz(): boolean {
    if (this.stateValue !== 'gameover' || this.gameOverResumeState === null) return false;
    this.livesRemaining = 1;
    this.stateValue = this.gameOverResumeState;
    this.gameOverResumeState = null;
    this.activeBlockExited = false;
    this.notify();
    return true;
  }

  resetSession(): void {
    this.physics.reset();
    this.tower.resetStructure();
    this.camera.reset();
    this.score.newSession();
    this.generator.reset(this.seed);
    this.clearEffects();
    this.activeBlockId = null;
    this.departingBlocks = [];
    this.activeBlockExited = false;
    this.accumulatorMs = 0;
    this.settleTimerMs = 0;
    this.dropElapsedMs = 0;
    this.clientRevisionValue += 1;
    this.lastFailureValue = null;
    this.stateValue = 'aiming';
    this.livesRemaining = 3;
    this.gameOverResumeState = null;
    this.pendingBlockType = null;
    if (!this.spawnNextBlock()) this.stateValue = 'ready';
    this.notify();
  }

  /* ---------------------------------------------------------------- */
  /* Internals                                                         */
  /* ---------------------------------------------------------------- */

  private updateTower(): TowerUpdate {
    const update = this.tower.update(
      this.physics.getBlocks(),
      this.physics.getContactEdges(),
    );
    if (this.activeBlockId !== null && (this.stateValue === 'falling' || this.stateValue === 'settling') && update.validBlockIds.has(this.activeBlockId)) {
      this.score.setCurrentHeight(update.currentHeightM);
    } else {
      this.score.update(update.currentHeightM, this.now());
    }
    return update;
  }

  private advanceState(deltaMs: number, update: TowerUpdate): void {
    if (this.stateValue === 'ready') {
      this.spawnNextBlock();
      return;
    }
    if (this.stateValue === 'aiming') {
      return;
    }

    if (
      this.stateValue !== 'falling' &&
      this.stateValue !== 'settling'
    ) {
      return;
    }

    if (this.activeBlockId === null) {
      this.handleDropFailure();
      return;
    }

    const active = this.findBlock(this.activeBlockId);
    if (!active || active.phase === 'removed') {
      this.handleDropFailure(this.activeBlockExited ? 'OUT_OF_BOUNDS' : 'SETTLE_TIMEOUT');
      return;
    }

    if (active.phase === 'falling') {
      this.stateValue = 'falling';
      this.settleTimerMs = 0;
    } else if (update.validBlockIds.has(this.activeBlockId)) {
      if (this.stateValue === 'falling') {
        this.stateValue = 'settling';
        this.settleTimerMs = 0;
      }
      this.settleTimerMs += deltaMs;
      if (this.settleTimerMs >= this.rules.config.postSettleDelayMs) {
        this.finalizeLanding(update);
        return;
      }
    } else {
      // A stationary block without a valid foundation connection is not a
      // successful landing. Keep waiting until it connects or times out.
      this.stateValue = 'settling';
      this.settleTimerMs = 0;
    }

    this.dropElapsedMs += deltaMs;
    if (this.dropElapsedMs >= this.rules.config.settleTimeoutMs) {
      this.handleDropFailure();
      return;
    }

  }

  private finalizeLanding(update: TowerUpdate): void {
    this.score.update(update.currentHeightM, this.now());
    this.score.recordCandidate(update.currentHeightM, this.now());
    this.activeBlockId = null;
    this.setState('aiming');
    this.settleTimerMs = 0;
    this.dropElapsedMs = 0;
    if (!this.spawnNextBlock()) {
      this.setState('ready');
    }
  }

  private handleDropFailure(reason: 'SETTLE_TIMEOUT' | 'OUT_OF_BOUNDS' = 'SETTLE_TIMEOUT'): void {
    // A timed-out block remains in the physics world and can continue falling.
    this.activeBlockId = null;
    this.activeBlockExited = false;
    this.settleTimerMs = 0;
    this.dropElapsedMs = 0;
    this.lastFailureValue = reason === 'SETTLE_TIMEOUT' ? reason : null;
    this.setState('ready');
    this.spawnNextBlock();
    this.notify();
  }

  private setState(state: NonPausedState): void {
    this.stateValue = state;
  }

  private getConnectedTowerTop(): number | null {
    const blocks = this.physics.getBlocks().filter(block => block.id !== this.activeBlockId && block.phase !== 'aiming' && block.phase !== 'removed' && this.rules.isBlockInsideBoard(block));
    const connected = this.rules.connectedBlockIds(blocks, this.physics.getContactEdges());
    let top: number | null = null;
    for (const block of blocks) if (connected.has(block.id) && Number.isFinite(block.topYWorldPx)) top = Math.min(top ?? block.topYWorldPx, block.topYWorldPx);
    return top;
  }

  private spawnNextBlock(): boolean {
    const type = this.pendingBlockType ?? this.generator.next();
    this.pendingBlockType = type;
    const size = this.rules.blockWorldSize(type, 0);
    const baseTopY = this.getConnectedTowerTop() ?? this.rules.config.foundationTopY;
    const xWorldPx = this.rules.boardCenterXWorldPx;
    const clearance = this.rules.config.spawnClearanceWorldPx;
    const cell = this.rules.config.cellSizeWorldPx;

    for (let attempt = 0; attempt < this.maxSpawnAttempts; attempt += 1) {
      this.blockSeq += 1;
      const id = `blk_${this.blockSeq}`;
      const yWorldPx =
        baseTopY - clearance - size.heightWorldPx / 2 - attempt * cell;
      const result = this.physics.createAimingBlock(
        id,
        type,
        xWorldPx,
        yWorldPx,
      );
      if (result.ok) {
        this.pendingBlockType = null;
        this.activeBlockId = id;
        this.setState('aiming');
        this.settleTimerMs = 0;
        this.dropElapsedMs = 0;
        return true;
      }
      if (result.reason === 'INVALID_STATE' || result.reason === 'NOT_FOUND') {
        break;
      }
    }

    this.activeBlockId = null;
    this.setState('ready');
    return false;
  }

  private getActiveBlock(): PhysicsBlock | null {
    if (this.activeBlockId === null) return null;
    return this.findBlock(this.activeBlockId) ?? null;
  }

  private findBlock(id: string): PhysicsBlock | undefined {
    return this.physics.getBlocks().find((block) => block.id === id);
  }

  private supportsEffect(kind: string): boolean {
    const modifier = isPhysicsModifierPort(this.physics) ? this.physics : null;
    switch (kind) {
      case 'gravity':
      case 'gravity_modifier':
      case 'knockback':
      case 'wobble':
        return modifier !== null;
      case 'stability':
      case 'stabilizer':
      case 'anchor':
        return typeof modifier?.setStabilityMultiplier === 'function';
      case 'slow_motion':
      case 'shield':
      case 'preview':
        return true;
      default:
        return false;
    }
  }

  private applyEffectKind(
    kind: string,
    magnitude: number,
    expiresAtMs: number,
    parameters: unknown,
  ): { result: EffectResult; cleanup: () => void } {
    const modifier = isPhysicsModifierPort(this.physics)
      ? this.physics
      : null;
    const noop = (): void => {};

    switch (kind) {
      case 'gravity':
      case 'gravity_modifier': {
        if (!modifier) return { result: 'UNSUPPORTED', cleanup: noop };
        // A challenge increases gravity; an event/power-up may override the
        // exact multiplier (e.g. low-gravity fun event) via parameters.
        const explicit = readNumberParameter(parameters, 'gravityMultiplier');
        const multiplier = clampMultiplier(
          explicit ?? 1 + 0.5 * magnitude,
          0.15,
          3,
        );
        const previous = this.gravityMultiplierValue;
        modifier.setGravityMultiplier(multiplier);
        this.gravityMultiplierValue = multiplier;
        return {
          result: 'APPLIED',
          cleanup: () => {
            modifier.setGravityMultiplier(previous);
            this.gravityMultiplierValue = previous;
          },
        };
      }

      case 'stability': {
        if (!modifier?.setStabilityMultiplier) {
          return { result: 'UNSUPPORTED', cleanup: noop };
        }
        // Challenge "stability" reduces stability; stabilizer/anchor boost it.
        const explicit = readNumberParameter(
          parameters,
          'stabilityMultiplier',
        );
        const multiplier = clampMultiplier(
          explicit ?? Math.max(0.2, 1 - 0.5 * magnitude),
          0.2,
          3,
        );
        const previous = this.stabilityMultiplierValue;
        modifier.setStabilityMultiplier(multiplier);
        this.stabilityMultiplierValue = multiplier;
        return {
          result: 'APPLIED',
          cleanup: () => {
            modifier.setStabilityMultiplier?.(previous);
            this.stabilityMultiplierValue = previous;
          },
        };
      }

      case 'stabilizer':
      case 'anchor': {
        if (!modifier?.setStabilityMultiplier) {
          return { result: 'UNSUPPORTED', cleanup: noop };
        }
        const explicit = readNumberParameter(
          parameters,
          'stabilityMultiplier',
        );
        const multiplier = clampMultiplier(explicit ?? 1 + magnitude, 0.2, 3);
        const previous = this.stabilityMultiplierValue;
        modifier.setStabilityMultiplier(multiplier);
        this.stabilityMultiplierValue = multiplier;
        return {
          result: 'APPLIED',
          cleanup: () => {
            modifier.setStabilityMultiplier?.(previous);
            this.stabilityMultiplierValue = previous;
          },
        };
      }

      case 'slow_motion': {
        const previous = this.simulationTimeScaleValue;
        const scale = Math.max(0.25, 1 - 0.5 * magnitude);
        this.simulationTimeScaleValue = scale;
        return {
          result: 'APPLIED',
          cleanup: () => {
            this.simulationTimeScaleValue = previous;
          },
        };
      }

      case 'knockback':
      case 'wobble': {
        if (!modifier) return { result: 'UNSUPPORTED', cleanup: noop };
        const targets = this.topValidBlockIds(3);
        if (targets.length === 0) {
          return { result: 'INVALID_STATE', cleanup: noop };
        }
        const isWobble = kind === 'wobble';
        const impulse = modifier.applyImpulseToBlocks(targets, {
          xWorldPxPerSec: (isWobble ? 70 : 220) * magnitude,
          yWorldPxPerSec: -60 * magnitude,
          angularDegPerSec: (isWobble ? 180 : 45) * magnitude,
        });
        if (!impulse.ok) {
          return { result: 'UNSUPPORTED', cleanup: noop };
        }
        return { result: 'APPLIED', cleanup: noop };
      }

      case 'shield': {
        this.shieldExpiresAtMs = Math.max(
          this.shieldExpiresAtMs ?? 0,
          expiresAtMs,
        );
        return { result: 'APPLIED', cleanup: noop };
      }

      case 'preview':
        return { result: 'APPLIED', cleanup: noop };

      default:
        return { result: 'UNSUPPORTED', cleanup: noop };
    }
  }

  private topValidBlockIds(limit: number): string[] {
    return [...this.tower.validBlocks]
      .sort((a, b) => a.topYWorldPx - b.topYWorldPx)
      .slice(0, Math.max(1, limit))
      .map((block) => block.id);
  }

  private removeEffect(effectId: string): void {
    const effect = this.activeEffects.get(effectId);
    if (!effect) return;
    effect.cleanup();
    this.activeEffects.delete(effectId);
  }

  private expireEffects(now: number): void {
    let changed = false;
    for (const [effectId, effect] of this.activeEffects.entries()) {
      if (effect.expiresAtMs <= now) {
        effect.cleanup();
        this.activeEffects.delete(effectId);
        changed = true;
      }
    }
    if (this.shieldExpiresAtMs !== null && this.shieldExpiresAtMs <= now) {
      this.shieldExpiresAtMs = null;
      changed = true;
    }
    if (changed) {
      // Expiry is a gameplay state change; listeners get a fresh view.
      for (const listener of [...this.listeners]) {
        try {
          listener(this.getViewWithoutExpiry());
        } catch {
          // A broken UI listener must not stop the simulation.
        }
      }
    }
  }

  private getViewWithoutExpiry(): TowerView {
    const score = this.score.getState();
    return {
      state: this.stateValue,
      livesRemaining: this.livesRemaining,
      currentHeightM: score.currentHeightM,
      localPersonalBestM: score.localPersonalBestM,
      verifiedPersonalBestM: score.verifiedPersonalBestM,
      activeBlock: this.getActiveBlock(),
      nextBlock: this.generator.peek(),
      blockCount: this.tower.blockCount,
      activeChunkIndex: this.chunkManager.getActiveChunkIndex(
        score.currentHeightM,
      ),
    };
  }

  private clearEffects(): void {
    for (const effect of this.activeEffects.values()) effect.cleanup();
    this.activeEffects.clear();
    this.seenEffectIds.clear();
    this.shieldExpiresAtMs = null;
    this.simulationTimeScaleValue = 1;
    this.gravityMultiplierValue = 1;
    this.stabilityMultiplierValue = 1;
  }

  private notify(): void {
    const view = this.getView();
    for (const listener of [...this.listeners]) {
      try {
        listener(view);
      } catch {
        // A broken UI listener must not stop the simulation.
      }
    }
  }
}

function fail(reason: PhysicsFailureReason): PhysicsResult {
  return { ok: false, reason };
}

/**
 * Effects in the same family write the same physics field, so stacking is
 * resolved per family rather than per raw string.
 */
/** Same list `applyEffectKind` switches on; keep the two in sync. */
function supportedEffectKinds(): readonly string[] {
  return [
    'gravity',
    'gravity_modifier',
    'stability',
    'stabilizer',
    'anchor',
    'slow_motion',
    'knockback',
    'wobble',
    'shield',
    'preview',
  ];
}

function effectFamily(kind: string): string {
  switch (kind) {
    case 'gravity':
    case 'gravity_modifier':
      return 'gravity';
    case 'stability':
    case 'stabilizer':
    case 'anchor':
      return 'stability';
    case 'knockback':
    case 'wobble':
      return 'impulse';
    default:
      return kind;
  }
}

function readMagnitude(effect: AuthorizedEffect, fallback: number): number {
  if (typeof effect.magnitude === 'number' && Number.isFinite(effect.magnitude)) {
    return effect.magnitude;
  }
  const parameters = effect.parameters;
  if (typeof parameters === 'number') return parameters;
  if (typeof parameters === 'object' && parameters !== null) {
    const value = (parameters as { magnitude?: unknown }).magnitude;
    if (typeof value === 'number' && Number.isFinite(value)) return value;
  }
  return fallback;
}

function readNumberParameter(
  parameters: unknown,
  key: string,
): number | undefined {
  if (typeof parameters !== 'object' || parameters === null) return undefined;
  const value = (parameters as Record<string, unknown>)[key];
  return typeof value === 'number' && Number.isFinite(value)
    ? value
    : undefined;
}

function clampMultiplier(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function createGameplayEngine(
  options: GameplayEngineOptions,
): GameplayEngine {
  return new GameplayEngine(options);
}

/** Re-exported for callers that want to type effect stacking explicitly. */
export type { GameplayEffectStacking };
