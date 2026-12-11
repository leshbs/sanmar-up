import type {
  ChallengeEffectKind,
  ChallengeStatus,
  QuizAttemptStatus,
  QuizCategory,
  QuizDifficulty,
  QuizOptionIndex,
} from '@sanmar/shared';

export type QuizQuestionRecord = {
  id: string;
  category: QuizCategory;
  difficulty: QuizDifficulty;
  prompt: string;
  options: [string, string, string, string];
  /** Never leaves the server before the attempt is answered. */
  correctOptionIndex: QuizOptionIndex;
};

export type QuizAttemptRecord = {
  id: string;
  userId: string;
  questionId: string;
  status: QuizAttemptStatus;
  startedAt: Date;
  expiresAt: Date;
  answeredAt: Date | null;
  chosenOptionIndex: QuizOptionIndex | null;
  correct: boolean | null;
};

export type ChallengeTokenRecord = {
  id: string;
  userId: string;
  attemptId: string;
  createdAt: Date;
  expiresAt: Date;
  usedAt: Date | null;
};

export type ChallengeRecord = {
  id: string;
  senderUserId: string;
  targetUserId: string;
  status: ChallengeStatus;
  effectId: string;
  effectKind: ChallengeEffectKind;
  effectMagnitude: number;
  effectDurationMs: number;
  createdAt: Date;
  expiresAt: Date;
  acknowledgedAt: Date | null;
  resolvedAt: Date | null;
  effectStartsAt: Date | null;
  effectExpiresAt: Date | null;
};

export type ChallengeResolution = {
  status: 'applied' | 'declined';
  acknowledgedAt: Date;
  resolvedAt: Date;
  effectStartsAt: Date | null;
  effectExpiresAt: Date | null;
};

/**
 * Persistence port for the competitive domain. It is deliberately separate from
 * `Store` so quiz/challenge tables stay owned by D5 while identity, sessions and
 * leaderboard stay owned by D4; the challenge module reads user records through
 * the core `Store` instead of querying D4 tables directly.
 *
 * Ordering and atomicity notes:
 * - `consumeChallengeToken` and `resolvePendingChallenge` are the atomic gates
 *   that make single-use tokens and single-resolution challenges safe.
 * - Counts used for soft limits (attempts/hour, challenges/day, cooldown) are
 *   advisory; a Prisma adapter must re-check them inside a serializable
 *   transaction before production rollout.
 */
export interface CompetitiveStore {
  /* quiz */
  listActiveQuizQuestions(): Promise<QuizQuestionRecord[]>;
  findQuizQuestion(id: string): Promise<QuizQuestionRecord | null>;
  findOpenQuizAttempt(userId: string, now: Date): Promise<QuizAttemptRecord | null>;
  createQuizAttempt(attempt: QuizAttemptRecord): Promise<QuizAttemptRecord>;
  findQuizAttempt(id: string): Promise<QuizAttemptRecord | null>;
  saveQuizAttempt(attempt: QuizAttemptRecord): Promise<QuizAttemptRecord>;
  countQuizAttemptsSince(userId: string, since: Date): Promise<number>;
  recentQuizQuestionIds(userId: string, limit: number): Promise<string[]>;

  /* challenge tokens */
  createChallengeToken(token: ChallengeTokenRecord): Promise<ChallengeTokenRecord>;
  findChallengeToken(id: string): Promise<ChallengeTokenRecord | null>;
  /** Marks the token used; resolves to null when it was already used or missing. */
  consumeChallengeToken(id: string, at: Date): Promise<ChallengeTokenRecord | null>;

  /* challenges */
  createChallenge(challenge: ChallengeRecord): Promise<ChallengeRecord>;
  findChallenge(id: string): Promise<ChallengeRecord | null>;
  saveChallenge(challenge: ChallengeRecord): Promise<ChallengeRecord>;
  /** Atomically resolves a pending challenge; null when it is no longer pending. */
  resolvePendingChallenge(
    id: string,
    resolution: ChallengeResolution,
  ): Promise<ChallengeRecord | null>;
  listChallengesForTarget(
    userId: string,
    status: ChallengeStatus | undefined,
    offset: number,
    limit: number,
  ): Promise<{ items: ChallengeRecord[]; total: number }>;
  countChallengesSentSince(userId: string, since: Date): Promise<number>;
  findLatestChallengeForTarget(targetUserId: string): Promise<ChallengeRecord | null>;
  findPendingChallengeBetween(
    senderUserId: string,
    targetUserId: string,
  ): Promise<ChallengeRecord | null>;
  countPendingChallengesForTarget(targetUserId: string): Promise<number>;
  /** Lazily expires pending challenges whose inbox TTL passed. */
  expireOverdueChallenges(now: Date): Promise<number>;
}
