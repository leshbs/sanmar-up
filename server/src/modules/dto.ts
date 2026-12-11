import type { ScoreDto, SessionDto, TowerSnapshot } from '@sanmar/shared';
import type { GameSessionRecord, ScoreRecord, TowerSnapshotRecord } from '../store/types.js';

export function toSessionDto(session: GameSessionRecord): SessionDto {
  return {
    sessionId: session.id,
    seed: session.seed,
    engineVersion: session.engineVersion,
    rulesetId: session.rulesetId,
    rulesetVersion: session.rulesetVersion,
    config: session.config,
    startedAt: session.startedAt.toISOString(),
  };
}

export function toScoreDto(score: ScoreRecord): ScoreDto {
  return {
    id: score.id,
    sessionId: score.sessionId,
    heightM: score.heightM,
    achievedAt: score.achievedAt.toISOString(),
    status: score.status,
    verifiedAt: score.verifiedAt ? score.verifiedAt.toISOString() : null,
    rejectionCode: score.rejectionCode,
  };
}

export function toTowerSnapshotDto(snapshot: TowerSnapshotRecord): TowerSnapshot {
  return {
    userId: snapshot.userId,
    sessionId: snapshot.sessionId,
    rulesetId: snapshot.rulesetId,
    rulesetVersion: snapshot.rulesetVersion,
    currentHeightM: snapshot.currentHeightM,
    totalBlockCount: snapshot.totalBlockCount,
    revision: snapshot.revision,
    activeChunk: snapshot.activeChunk,
    updatedAt: snapshot.updatedAt.toISOString(),
  };
}
