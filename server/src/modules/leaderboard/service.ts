import type { LeaderboardEntry, LeaderboardWindow } from '@sanmar/shared';
import type { LeaderboardCandidate, Store } from '../../store/types.js';

const DAY_MS = 24 * 60 * 60 * 1000;

export type RankingRow = {
  rank: number;
  score: LeaderboardCandidate;
};

/** Deterministic ordering: height desc, achievedAt asc, userId asc. */
function compare(a: LeaderboardCandidate, b: LeaderboardCandidate): number {
  if (a.heightM !== b.heightM) return b.heightM - a.heightM;
  const byTime = a.achievedAt.getTime() - b.achievedAt.getTime();
  if (byTime !== 0) return byTime;
  return a.userId.localeCompare(b.userId);
}

/**
 * One row per player: their best verified score in the window. For `24h` the
 * window is rolling, so an expired best naturally falls back to the next
 * verified score still inside the window.
 */
export function rankCandidates(candidates: LeaderboardCandidate[]): RankingRow[] {
  const bestByUser = new Map<string, LeaderboardCandidate>();
  for (const candidate of candidates) {
    const current = bestByUser.get(candidate.userId);
    if (!current || compare(candidate, current) < 0) {
      bestByUser.set(candidate.userId, candidate);
    }
  }
  return [...bestByUser.values()]
    .sort(compare)
    .map((score, index) => ({ rank: index + 1, score }));
}

export function windowStart(window: LeaderboardWindow, now: Date): Date | null {
  return window === '24h' ? new Date(now.getTime() - DAY_MS) : null;
}

export async function buildRanking(
  store: Store,
  rulesetId: string,
  window: LeaderboardWindow,
  now: Date,
): Promise<RankingRow[]> {
  const candidates = await store.listAllVerifiedScores(rulesetId, windowStart(window, now));
  return rankCandidates(candidates);
}

export async function toLeaderboardEntry(
  store: Store,
  rulesetId: string,
  row: RankingRow,
): Promise<LeaderboardEntry> {
  const snapshot = await store.getSnapshotByUserId(row.score.userId);
  const usableSnapshot = snapshot && snapshot.rulesetId === rulesetId ? snapshot : null;
  return {
    rank: row.rank,
    userId: row.score.userId,
    username: row.score.username,
    avatarUrl: row.score.avatarUrl,
    scoreHeightM: row.score.heightM,
    scoreAchievedAt: row.score.achievedAt.toISOString(),
    currentHeightM: usableSnapshot?.currentHeightM ?? 0,
    activeChunkIndex: usableSnapshot?.activeChunk?.chunkIndex ?? null,
  };
}
