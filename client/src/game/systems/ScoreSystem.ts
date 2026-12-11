/**
 * Local score state (D2). D4 owns verified scores; this module only separates
 * current height, local personal best, verified personal best, and the local
 * candidate history that D3/D4 may later submit.
 */

import type { ScoreStatus } from '@sanmar/shared';
import { GameRules } from '../rules/GameRules.js';

export type LocalScoreStatus = Extract<ScoreStatus, 'pending'> | 'local';

export type LocalScoreRecord = {
  id: string;
  heightM: number;
  achievedAtMs: number;
  status: LocalScoreStatus;
};

export type ScoreState = {
  currentHeightM: number;
  localPersonalBestM: number;
  verifiedPersonalBestM: number | null;
  sessionBestM: number;
  isNewPersonalBest: boolean;
  records: readonly LocalScoreRecord[];
};

export type ScoreSystemOptions = {
  localPersonalBestM?: number;
  verifiedPersonalBestM?: number | null;
  maxRecords?: number;
  now?: () => number;
};

const DEFAULT_MAX_RECORDS = 2_000;

export class ScoreSystem {
  private currentHeightMValue = 0;
  private localPersonalBestMValue: number;
  private verifiedPersonalBestMValue: number | null;
  private sessionBestMValue = 0;
  private newPersonalBest = false;
  private readonly records: LocalScoreRecord[] = [];
  private recordSeq = 0;
  private readonly maxRecords: number;
  private readonly now: () => number;

  constructor(
    readonly rules: GameRules,
    options: ScoreSystemOptions = {},
  ) {
    this.localPersonalBestMValue = this.sanitizePersonalBest(
      options.localPersonalBestM ?? 0,
    );
    this.verifiedPersonalBestMValue = this.sanitizeVerifiedBest(
      options.verifiedPersonalBestM ?? null,
    );
    this.maxRecords = Math.max(1, options.maxRecords ?? DEFAULT_MAX_RECORDS);
    this.now = options.now ?? (() => Date.now());
  }

  /**
   * Record a tower measurement. Current height may rise or fall; personal
   * best only rises and is never lowered by a collapse or a challenge.
   */
  update(heightM: number, achievedAtMs = this.now()): ScoreState {
    if (!this.rules.isHeightPlausible(heightM)) {
      return this.getState();
    }

    const previousHeightM = this.currentHeightMValue;
    this.currentHeightMValue = heightM;
    this.newPersonalBest = false;

    if (heightM > this.sessionBestMValue) {
      this.sessionBestMValue = heightM;
    }

    if (heightM > this.localPersonalBestMValue) {
      this.localPersonalBestMValue = heightM;
      this.newPersonalBest = true;
    }

    const changedMeaningfully = Math.abs(heightM - previousHeightM) > 1e-9;
    if (changedMeaningfully && heightM > 0) {
      this.pushRecord(heightM, achievedAtMs);
    }

    return this.getState();
  }

  /** Called when a landing is finalised, even if the height did not change. */
  recordCandidate(heightM: number, achievedAtMs = this.now()): void {
    if (!this.rules.isHeightPlausible(heightM) || heightM <= 0) return;
    this.pushRecord(heightM, achievedAtMs);
  }

  setCurrentHeight(heightM: number): void {
    this.currentHeightMValue = this.rules.isHeightPlausible(heightM)
      ? heightM
      : 0;
  }

  setVerifiedPersonalBestM(value: number | null): void {
    this.verifiedPersonalBestMValue = this.sanitizeVerifiedBest(value);
  }

  /** Start a new run; the local/verified personal bests survive. */
  newSession(): void {
    this.currentHeightMValue = 0;
    this.sessionBestMValue = 0;
    this.newPersonalBest = false;
    this.records.length = 0;
  }

  canSubmit(heightM: number): boolean {
    return (
      this.rules.isHeightPlausible(heightM) &&
      heightM > 0 &&
      heightM <= this.rules.config.maxHeightM
    );
  }

  getState(): ScoreState {
    return {
      currentHeightM: this.currentHeightMValue,
      localPersonalBestM: this.localPersonalBestMValue,
      verifiedPersonalBestM: this.verifiedPersonalBestMValue,
      sessionBestM: this.sessionBestMValue,
      isNewPersonalBest: this.newPersonalBest,
      records: [...this.records],
    };
  }

  get currentHeightM(): number {
    return this.currentHeightMValue;
  }

  get localPersonalBestM(): number {
    return this.localPersonalBestMValue;
  }

  get verifiedPersonalBestM(): number | null {
    return this.verifiedPersonalBestMValue;
  }

  get sessionBestM(): number {
    return this.sessionBestMValue;
  }

  private pushRecord(heightM: number, achievedAtMs: number): void {
    this.recordSeq += 1;
    this.records.push({
      id: `local_${achievedAtMs}_${this.recordSeq}`,
      heightM,
      achievedAtMs,
      status: 'local',
    });
    if (this.records.length > this.maxRecords) {
      this.records.splice(0, this.records.length - this.maxRecords);
    }
  }

  private sanitizePersonalBest(value: number): number {
    return this.rules.isHeightPlausible(value) ? Math.max(0, value) : 0;
  }

  private sanitizeVerifiedBest(value: number | null): number | null {
    if (value === null) return null;
    if (!this.rules.isHeightPlausible(value)) {
      return this.verifiedPersonalBestMValue;
    }
    return Math.max(this.verifiedPersonalBestMValue ?? 0, value);
  }
}
