import type { ChallengeStatus } from '@sanmar/shared';
import { apiErrors } from '../errors.js';
import type {
  ChallengeRecord,
  ChallengeResolution,
  ChallengeTokenRecord,
  CompetitiveStore,
  CreateChallengeInput,
  QuizAttemptLimits,
  QuizAttemptRecord,
  QuizQuestionRecord,
} from './competitive.js';

function clone<T extends object>(value: T): T {
  return { ...value };
}

function newestFirst(a: ChallengeRecord, b: ChallengeRecord): number {
  const delta = b.createdAt.getTime() - a.createdAt.getTime();
  if (delta !== 0) return delta;
  if (a.id === b.id) return 0;
  return a.id < b.id ? 1 : -1;
}

/**
 * Zero-setup competitive store used by `STORE=memory` and the test suite.
 * Reads return copies so a service cannot mutate stored state by accident.
 */
export class MemoryCompetitiveStore implements CompetitiveStore {
  private readonly questions = new Map<string, QuizQuestionRecord>();
  private readonly attempts = new Map<string, QuizAttemptRecord>();
  private readonly tokens = new Map<string, ChallengeTokenRecord>();
  private readonly challenges = new Map<string, ChallengeRecord>();

  constructor(questions: readonly QuizQuestionRecord[] = []) {
    for (const question of questions) this.questions.set(question.id, clone(question));
  }

  /* quiz */

  async listActiveQuizQuestions(): Promise<QuizQuestionRecord[]> {
    return [...this.questions.values()].map(clone);
  }

  async findQuizQuestion(id: string): Promise<QuizQuestionRecord | null> {
    const question = this.questions.get(id);
    return question ? clone(question) : null;
  }

  async findOpenQuizAttempt(userId: string, now: Date): Promise<QuizAttemptRecord | null> {
    const open = [...this.attempts.values()]
      .filter(
        (attempt) =>
          attempt.userId === userId &&
          attempt.status === 'open' &&
          attempt.expiresAt.getTime() > now.getTime(),
      )
      .sort((a, b) => b.startedAt.getTime() - a.startedAt.getTime());
    return open.length > 0 ? clone(open[0]!) : null;
  }

  async createQuizAttempt(
    attempt: QuizAttemptRecord,
    limits?: QuizAttemptLimits,
  ): Promise<QuizAttemptRecord> {
    const open = await this.findOpenQuizAttempt(attempt.userId, attempt.startedAt);
    if (open) {
      throw apiErrors.conflict('An open quiz attempt already exists', {
        attemptId: open.id,
        expiresAt: open.expiresAt.toISOString(),
      });
    }
    if (limits) {
      const recent = await this.countQuizAttemptsSince(attempt.userId, limits.windowStart);
      if (recent >= limits.maxPerHour) {
        throw apiErrors.rateLimited('Quiz attempt limit reached, try again later');
      }
    }
    this.attempts.set(attempt.id, clone(attempt));
    return clone(attempt);
  }

  async findQuizAttempt(id: string): Promise<QuizAttemptRecord | null> {
    const attempt = this.attempts.get(id);
    return attempt ? clone(attempt) : null;
  }

  async saveQuizAttempt(attempt: QuizAttemptRecord): Promise<QuizAttemptRecord> {
    this.attempts.set(attempt.id, clone(attempt));
    return clone(attempt);
  }

  /** Mirrors the adapter gate: only an `open` attempt can be answered once. */
  async confirmQuizAttempt(attempt: QuizAttemptRecord): Promise<QuizAttemptRecord | null> {
    const current = this.attempts.get(attempt.id);
    if (!current || current.status !== 'open') return null;
    this.attempts.set(attempt.id, clone(attempt));
    return clone(attempt);
  }

  async countQuizAttemptsSince(userId: string, since: Date): Promise<number> {
    let count = 0;
    for (const attempt of this.attempts.values()) {
      if (attempt.userId === userId && attempt.startedAt.getTime() >= since.getTime()) count += 1;
    }
    return count;
  }

  async recentQuizQuestionIds(userId: string, limit: number): Promise<string[]> {
    const attempts = [...this.attempts.values()]
      .filter((attempt) => attempt.userId === userId)
      .sort((a, b) => b.startedAt.getTime() - a.startedAt.getTime())
      .slice(0, Math.max(0, limit));
    return attempts.map((attempt) => attempt.questionId);
  }

  /* challenge tokens */

  async createChallengeToken(token: ChallengeTokenRecord): Promise<ChallengeTokenRecord> {
    this.tokens.set(token.id, clone(token));
    return clone(token);
  }

  async findChallengeToken(id: string): Promise<ChallengeTokenRecord | null> {
    const token = this.tokens.get(id);
    return token ? clone(token) : null;
  }

  async consumeChallengeToken(id: string, at: Date): Promise<ChallengeTokenRecord | null> {
    const token = this.tokens.get(id);
    if (!token || token.usedAt !== null) return null;
    const used = { ...token, usedAt: at };
    this.tokens.set(id, used);
    return clone(used);
  }

  /* challenges */

  /**
   * Mirrors the adapter contract: the token is spent and the quotas in
   * `input.limits` are re-checked before the insert. There is no await between
   * the checks and the writes, so the event loop cannot interleave another
   * request here even though this is not a database transaction.
   */
  async createChallenge(input: CreateChallengeInput): Promise<ChallengeRecord | null> {
    const { challenge, limits, tokenId } = input;
    const token = this.tokens.get(tokenId);
    if (!token || token.usedAt !== null || token.userId !== challenge.senderUserId) {
      return null;
    }
    if (this.countSentSince(challenge.senderUserId, limits.sentSince) >= limits.senderLimitPer24h) {
      throw new Error('challenge store: daily sender limit reached');
    }
    if (this.countPendingForTarget(challenge.targetUserId) >= limits.maxPendingPerTarget) {
      throw new Error('challenge store: target inbox is full');
    }
    this.tokens.set(tokenId, { ...token, usedAt: challenge.createdAt });
    this.challenges.set(challenge.id, clone(challenge));
    return clone(challenge);
  }

  private countSentSince(userId: string, since: Date): number {
    let count = 0;
    for (const challenge of this.challenges.values()) {
      if (challenge.senderUserId === userId && challenge.createdAt >= since) count += 1;
    }
    return count;
  }

  private countPendingForTarget(targetUserId: string): number {
    let count = 0;
    for (const challenge of this.challenges.values()) {
      if (challenge.targetUserId === targetUserId && challenge.status === 'pending') {
        count += 1;
      }
    }
    return count;
  }

  async findChallenge(id: string): Promise<ChallengeRecord | null> {
    const challenge = this.challenges.get(id);
    return challenge ? clone(challenge) : null;
  }

  async saveChallenge(challenge: ChallengeRecord): Promise<ChallengeRecord> {
    this.challenges.set(challenge.id, clone(challenge));
    return clone(challenge);
  }

  async resolvePendingChallenge(
    id: string,
    resolution: ChallengeResolution,
  ): Promise<ChallengeRecord | null> {
    const challenge = this.challenges.get(id);
    if (!challenge || challenge.status !== 'pending') return null;
    const resolved: ChallengeRecord = {
      ...challenge,
      status: resolution.status,
      acknowledgedAt: resolution.acknowledgedAt,
      resolvedAt: resolution.resolvedAt,
      effectStartsAt: resolution.effectStartsAt,
      effectExpiresAt: resolution.effectExpiresAt,
    };
    this.challenges.set(id, resolved);
    return clone(resolved);
  }

  async listChallengesForTarget(
    userId: string,
    status: ChallengeStatus | undefined,
    offset: number,
    limit: number,
  ): Promise<{ items: ChallengeRecord[]; total: number }> {
    const matching = [...this.challenges.values()]
      .filter(
        (challenge) =>
          challenge.targetUserId === userId &&
          (status === undefined || challenge.status === status),
      )
      .sort(newestFirst);
    return {
      items: matching.slice(offset, offset + limit).map(clone),
      total: matching.length,
    };
  }

  async countChallengesSentSince(userId: string, since: Date): Promise<number> {
    let count = 0;
    for (const challenge of this.challenges.values()) {
      if (
        challenge.senderUserId === userId &&
        challenge.createdAt.getTime() >= since.getTime()
      ) {
        count += 1;
      }
    }
    return count;
  }

  async findLatestChallengeForTarget(targetUserId: string): Promise<ChallengeRecord | null> {
    const matching = [...this.challenges.values()]
      .filter((challenge) => challenge.targetUserId === targetUserId)
      .sort(newestFirst);
    return matching.length > 0 ? clone(matching[0]!) : null;
  }

  async findPendingChallengeBetween(
    senderUserId: string,
    targetUserId: string,
  ): Promise<ChallengeRecord | null> {
    for (const challenge of this.challenges.values()) {
      if (
        challenge.status === 'pending' &&
        challenge.senderUserId === senderUserId &&
        challenge.targetUserId === targetUserId
      ) {
        return clone(challenge);
      }
    }
    return null;
  }

  async countPendingChallengesForTarget(targetUserId: string): Promise<number> {
    let count = 0;
    for (const challenge of this.challenges.values()) {
      if (challenge.targetUserId === targetUserId && challenge.status === 'pending') count += 1;
    }
    return count;
  }

  async expireOverdueChallenges(now: Date): Promise<number> {
    let expired = 0;
    for (const [id, challenge] of this.challenges) {
      if (challenge.status === 'pending' && challenge.expiresAt.getTime() <= now.getTime()) {
        this.challenges.set(id, {
          ...challenge,
          status: 'expired',
          resolvedAt: now,
        });
        expired += 1;
      }
    }
    return expired;
  }
}
