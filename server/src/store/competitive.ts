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
 *   advisory in the memory adapter; `PrismaCompetitiveStore` re-checks them
 *   inside a serializable transaction so production cannot be raced.
 */
/**
 * Quota values are passed to the adapter instead of imported there, so this port
 * owns no game-balancing constant and any adapter can enforce them atomically.
 */
export type ChallengeLimits = {
  /** Counts challenges created at or after this instant for the daily limit. */
  sentSince: Date;
  senderLimitPer24h: number;
  targetCooldownMs: number;
  maxPendingPerTarget: number;
};

export type CreateChallengeInput = {
  tokenId: string;
  challenge: ChallengeRecord;
  limits: ChallengeLimits;
};

export type QuizAttemptLimits = {
  /** Attempts started at or after this instant count towards the hourly quota. */
  windowStart: Date;
  maxPerHour: number;
};

export interface CompetitiveStore {
  /* quiz */
  listActiveQuizQuestions(): Promise<QuizQuestionRecord[]>;
  findQuizQuestion(id: string): Promise<QuizQuestionRecord | null>;
  findOpenQuizAttempt(userId: string, now: Date): Promise<QuizAttemptRecord | null>;
  /** Re-checks the open-attempt rule and, when given, the hourly quota atomically. */
  createQuizAttempt(
    attempt: QuizAttemptRecord,
    limits?: QuizAttemptLimits,
  ): Promise<QuizAttemptRecord>;
  findQuizAttempt(id: string): Promise<QuizAttemptRecord | null>;
  saveQuizAttempt(attempt: QuizAttemptRecord): Promise<QuizAttemptRecord>;
  /**
   * Atomically moves an attempt from `open` to answered; resolves to null when it
   * was already answered or already expired, so answers cannot be overwritten.
   */
  confirmQuizAttempt(attempt: QuizAttemptRecord): Promise<QuizAttemptRecord | null>;
  countQuizAttemptsSince(userId: string, since: Date): Promise<number>;
  recentQuizQuestionIds(userId: string, limit: number): Promise<string[]>;

  /* challenge tokens */
  createChallengeToken(token: ChallengeTokenRecord): Promise<ChallengeTokenRecord>;
  findChallengeToken(id: string): Promise<ChallengeTokenRecord | null>;
  /** Marks the token used; resolves to null when it was already used or missing. */
  consumeChallengeToken(id: string, at: Date): Promise<ChallengeTokenRecord | null>;
  /**
   * Records a challenge and re-checks the quotas in `input.limits` atomically,
   * including spending `input.tokenId`. Resolves to null when the token was
   * already spent, so one quiz answer can only ever create one challenge.
   */
  createChallenge(input: CreateChallengeInput): Promise<ChallengeRecord | null>;

  /* challenges */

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
