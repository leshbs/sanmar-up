import { Prisma, PrismaClient } from '@prisma/client';
import { QUIZ_CATEGORIES, QUIZ_DIFFICULTIES } from '@sanmar/shared';
import type {
  ChallengeEffectKind,
  ChallengeStatus,
  QuizAttemptStatus,
  QuizOptionIndex,
} from '@sanmar/shared';
import type { AppConfig } from '../config.js';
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

type QuestionRow = Prisma.QuizQuestionGetPayload<Record<string, never>>;
type AttemptRow = Prisma.QuizAttemptGetPayload<Record<string, never>>;
type TokenRow = Prisma.ChallengeTokenGetPayload<Record<string, never>>;
type ChallengeRow = Prisma.ChallengeGetPayload<Record<string, never>>;

type OptionTuple = [string, string, string, string];

function isQuizOptionIndex(value: number): value is QuizOptionIndex {
  return value === 0 || value === 1 || value === 2 || value === 3;
}

function mapOptions(value: Prisma.JsonValue): OptionTuple {
  if (!Array.isArray(value) || value.length !== 4) {
    throw new Error('quiz question row is malformed: expected four options');
  }
  const options = value.map((entry) => (typeof entry === 'string' ? entry : null));
  if (options.some((entry) => entry === null)) {
    throw new Error('quiz question row is malformed: expected four options');
  }
  return [options[0]!, options[1]!, options[2]!, options[3]!];
}

function mapQuestion(row: QuestionRow): QuizQuestionRecord {
  const category = QUIZ_CATEGORIES.find((value) => value === row.category);
  const difficulty = QUIZ_DIFFICULTIES.find((value) => value === row.difficulty);
  if (!category) throw new Error(`quiz question ${row.id} has unknown category ${row.category}`);
  if (!difficulty) throw new Error(`quiz question ${row.id} has unknown difficulty ${row.difficulty}`);
  if (!isQuizOptionIndex(row.correctOptionIndex)) {
    throw new Error(`quiz question ${row.id} has an out-of-range correct option`);
  }
  return {
    id: row.id,
    category,
    difficulty,
    prompt: row.prompt,
    options: mapOptions(row.options),
    correctOptionIndex: row.correctOptionIndex,
  };
}

function mapAttempt(row: AttemptRow): QuizAttemptRecord {
  const chosen = row.chosenOptionIndex;
  if (chosen !== null && !isQuizOptionIndex(chosen)) {
    throw new Error(`quiz attempt ${row.id} has an out-of-range option index`);
  }
  return {
    id: row.id,
    userId: row.userId,
    questionId: row.questionId,
    status: row.status as QuizAttemptStatus,
    startedAt: row.startedAt,
    expiresAt: row.expiresAt,
    answeredAt: row.answeredAt,
    chosenOptionIndex: chosen,
    correct: row.correct,
  };
}

function mapToken(row: TokenRow): ChallengeTokenRecord {
  return {
    id: row.id,
    userId: row.userId,
    attemptId: row.attemptId,
    createdAt: row.createdAt,
    expiresAt: row.expiresAt,
    usedAt: row.usedAt,
  };
}

function mapChallenge(row: ChallengeRow): ChallengeRecord {
  return {
    id: row.id,
    senderUserId: row.senderUserId,
    targetUserId: row.targetUserId,
    status: row.status as ChallengeStatus,
    effectId: row.effectId,
    effectKind: row.effectKind as ChallengeEffectKind,
    effectMagnitude: row.effectMagnitude,
    effectDurationMs: row.effectDurationMs,
    createdAt: row.createdAt,
    expiresAt: row.expiresAt,
    acknowledgedAt: row.acknowledgedAt,
    resolvedAt: row.resolvedAt,
    effectStartsAt: row.effectStartsAt,
    effectExpiresAt: row.effectExpiresAt,
  };
}

/** Statuses that still count against the target inbox allowance. */
const BLOCKING_STATUSES: ChallengeStatus[] = ['pending', 'applied'];

const SERIALIZABLE = { isolationLevel: Prisma.TransactionIsolationLevel.Serializable };

/**
 * Internal sentinel for a token that another request already spent. It never
 * escapes the adapter: it is mapped to `null` so the caller answers 409 exactly
 * like it would for the advisory pre-check.
 */
class TokenSpentError extends Error {
  constructor() {
    super('challenge token was already spent');
  }
}

function isSerializationFailure(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    (error.code === 'P2034' || error.meta?.code === '40001' || error.meta?.code === '40P01')
  );
}

function isUniqueViolation(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002';
}

/**
 * PostgreSQL adapter for the competitive port. Every rule that must not race is
 * decided inside one serializable transaction: token consumption together with
 * the challenge insert, challenge acknowledgement, new quiz attempts, and the
 * quiz/challenge quotas. `QuizService` and `ChallengeService` stay unchanged and
 * keep their advisory pre-checks for friendly errors; this adapter enforces them.
 *
 * A lost race surfaces as PostgreSQL `40001`/`40P01` and is mapped to the same
 * 409 response the advisory pre-check would have produced, so a client never
 * sees a 500 for a rule that another request happened to hit first.
 */
export class PrismaCompetitiveStore implements CompetitiveStore {
  private constructor(private readonly prisma: PrismaClient) {}

  static async connect(config: AppConfig): Promise<PrismaCompetitiveStore> {
    if (!config.databaseUrl) {
      throw new Error('DATABASE_URL is required when STORE=prisma');
    }
    const prisma = new PrismaClient({
      datasources: { db: { url: config.databaseUrl } },
      log: config.nodeEnv === 'development' ? ['warn', 'error'] : [],
    });
    await prisma.$connect();
    return new PrismaCompetitiveStore(prisma);
  }

  async disconnect(): Promise<void> {
    await this.prisma.$disconnect();
  }

  /** Inserts the v1 quiz bank; existing rows are left untouched. */
  async seedQuizQuestions(questions: readonly QuizQuestionRecord[]): Promise<number> {
    if (questions.length === 0) return 0;
    const created = await this.prisma.quizQuestion.createMany({
      data: questions.map((question) => ({
        id: question.id,
        category: question.category,
        difficulty: question.difficulty,
        prompt: question.prompt,
        options: [...question.options],
        correctOptionIndex: question.correctOptionIndex,
        active: true,
      })),
      skipDuplicates: true,
    });
    return created.count;
  }

  /* quiz */

  async listActiveQuizQuestions(): Promise<QuizQuestionRecord[]> {
    const rows = await this.prisma.quizQuestion.findMany({
      where: { active: true },
      orderBy: { id: 'asc' },
    });
    return rows.map(mapQuestion);
  }

  async findQuizQuestion(id: string): Promise<QuizQuestionRecord | null> {
    const row = await this.prisma.quizQuestion.findUnique({ where: { id } });
    return row ? mapQuestion(row) : null;
  }

  async findOpenQuizAttempt(userId: string, now: Date): Promise<QuizAttemptRecord | null> {
    const row = await this.prisma.quizAttempt.findFirst({
      where: { userId, status: 'open', expiresAt: { gt: now } },
      orderBy: { startedAt: 'desc' },
    });
    return row ? mapAttempt(row) : null;
  }

  /** One open attempt per player and the hourly quota are enforced atomically. */
  async createQuizAttempt(
    attempt: QuizAttemptRecord,
    limits?: QuizAttemptLimits,
  ): Promise<QuizAttemptRecord> {
    try {
      const row = await this.prisma.$transaction(async (tx) => {
        const open = await tx.quizAttempt.findFirst({
          where: {
            userId: attempt.userId,
            status: 'open',
            expiresAt: { gt: attempt.startedAt },
          },
          select: { id: true, expiresAt: true },
        });
        if (open) {
          throw apiErrors.conflict('An open quiz attempt already exists', {
            attemptId: open.id,
            expiresAt: open.expiresAt.toISOString(),
          });
        }
        if (limits) {
          const recent = await tx.quizAttempt.count({
            where: { userId: attempt.userId, startedAt: { gte: limits.windowStart } },
          });
          if (recent >= limits.maxPerHour) {
            throw apiErrors.rateLimited('Quiz attempt limit reached, try again later');
          }
        }
        return tx.quizAttempt.create({
          data: {
            id: attempt.id,
            userId: attempt.userId,
            questionId: attempt.questionId,
            status: attempt.status,
            startedAt: attempt.startedAt,
            expiresAt: attempt.expiresAt,
            answeredAt: attempt.answeredAt,
            chosenOptionIndex: attempt.chosenOptionIndex,
            correct: attempt.correct,
          },
        });
      }, SERIALIZABLE);
      return mapAttempt(row);
    } catch (error) {
      if (isSerializationFailure(error)) {
        // Another request created an attempt at the same moment.
        throw apiErrors.conflict('An open quiz attempt already exists');
      }
      throw error;
    }
  }

  async findQuizAttempt(id: string): Promise<QuizAttemptRecord | null> {
    const row = await this.prisma.quizAttempt.findUnique({ where: { id } });
    return row ? mapAttempt(row) : null;
  }

  async saveQuizAttempt(attempt: QuizAttemptRecord): Promise<QuizAttemptRecord> {
    const row = await this.prisma.quizAttempt.update({
      where: { id: attempt.id },
      data: {
        status: attempt.status,
        answeredAt: attempt.answeredAt,
        chosenOptionIndex: attempt.chosenOptionIndex,
        correct: attempt.correct,
      },
    });
    return mapAttempt(row);
  }

  async countQuizAttemptsSince(userId: string, since: Date): Promise<number> {
    return this.prisma.quizAttempt.count({ where: { userId, startedAt: { gte: since } } });
  }

  async recentQuizQuestionIds(userId: string, limit: number): Promise<string[]> {
    if (limit <= 0) return [];
    const rows = await this.prisma.quizAttempt.findMany({
      where: { userId },
      orderBy: { startedAt: 'desc' },
      take: limit,
      select: { questionId: true },
    });
    return rows.map((row) => row.questionId);
  }

  /**
   * Answers the attempt only while it is still `open`. The conditional update is
   * the gate, so a duplicate submit or an expired attempt can never overwrite an
   * existing answer.
   */
  async confirmQuizAttempt(
    attempt: QuizAttemptRecord,
  ): Promise<QuizAttemptRecord | null> {
    const where = { id: attempt.id, status: 'open' } as const;
    const { count } = await this.prisma.quizAttempt.updateMany({
      where,
      data: {
        status: attempt.status,
        answeredAt: attempt.answeredAt,
        chosenOptionIndex: attempt.chosenOptionIndex,
        correct: attempt.correct,
      },
    });
    if (count === 0) return null;
    return this.findQuizAttempt(attempt.id);
  }

  /* challenge tokens */

  async createChallengeToken(token: ChallengeTokenRecord): Promise<ChallengeTokenRecord> {
    const row = await this.prisma.challengeToken.create({
      data: {
        id: token.id,
        userId: token.userId,
        attemptId: token.attemptId,
        createdAt: token.createdAt,
        expiresAt: token.expiresAt,
        usedAt: token.usedAt,
      },
    });
    return mapToken(row);
  }

  async findChallengeToken(id: string): Promise<ChallengeTokenRecord | null> {
    const row = await this.prisma.challengeToken.findUnique({ where: { id } });
    return row ? mapToken(row) : null;
  }

  /**
   * Atomic single-use gate. `updateMany` only touches tokens that are still
   * unused, so two concurrent requests can never both consume one token.
   */
  async consumeChallengeToken(id: string, at: Date): Promise<ChallengeTokenRecord | null> {
    const { count } = await this.prisma.challengeToken.updateMany({
      where: { id, usedAt: null },
      data: { usedAt: at },
    });
    if (count === 0) return null;
    return this.findChallengeToken(id);
  }

  /* challenges */

  /**
   * Spends the token and re-checks the daily sender quota, target cooldown,
   * duplicate and inbox rules in the same serializable transaction as the
   * insert, so a burst of requests cannot slip past the advisory pre-checks in
   * `ChallengeService`. Resolves to null when the token was already spent.
   */
  async createChallenge(input: CreateChallengeInput): Promise<ChallengeRecord | null> {
    const { challenge, limits } = input;
    try {
      const row = await this.prisma.$transaction(async (tx) => {
        // Conditional update: the row lock serialises concurrent spenders.
        const spent = await tx.challengeToken.updateMany({
          where: { id: input.tokenId, usedAt: null, userId: challenge.senderUserId },
          data: { usedAt: challenge.createdAt },
        });
        if (spent.count === 0) {
          throw new TokenSpentError();
        }
        const tokenAlreadyUsed = await tx.challenge.findUnique({
          where: { tokenId: input.tokenId },
          select: { id: true },
        });
        if (tokenAlreadyUsed) {
          throw new TokenSpentError();
        }

        const sentRecently = await tx.challenge.count({
          where: { senderUserId: challenge.senderUserId, createdAt: { gte: limits.sentSince } },
        });
        if (sentRecently >= limits.senderLimitPer24h) {
          throw apiErrors.rateLimited('Daily challenge limit reached, try again later');
        }

        const latest = await tx.challenge.findFirst({
          where: { targetUserId: challenge.targetUserId },
          orderBy: { createdAt: 'desc' },
          select: { id: true, createdAt: true },
        });
        if (latest) {
          const elapsedMs = challenge.createdAt.getTime() - latest.createdAt.getTime();
          if (elapsedMs < limits.targetCooldownMs) {
            throw apiErrors.conflict('Target is under protection cooldown', {
              retryAfterMs: limits.targetCooldownMs - elapsedMs,
            });
          }
        }

        const duplicate = await tx.challenge.findFirst({
          where: {
            senderUserId: challenge.senderUserId,
            targetUserId: challenge.targetUserId,
            status: 'pending',
          },
          select: { id: true },
        });
        if (duplicate) {
          throw apiErrors.conflict('A challenge to this player is already pending', {
            challengeId: duplicate.id,
          });
        }

        const blockingForTarget = await tx.challenge.count({
          where: {
            targetUserId: challenge.targetUserId,
            status: { in: BLOCKING_STATUSES },
          },
        });
        if (blockingForTarget >= limits.maxPendingPerTarget) {
          throw apiErrors.conflict('Target inbox is full, try again later');
        }

        return tx.challenge.create({
          data: {
            id: challenge.id,
            tokenId: input.tokenId,
            senderUserId: challenge.senderUserId,
            targetUserId: challenge.targetUserId,
            status: challenge.status,
            effectId: challenge.effectId,
            effectKind: challenge.effectKind,
            effectMagnitude: challenge.effectMagnitude,
            effectDurationMs: challenge.effectDurationMs,
            createdAt: challenge.createdAt,
            expiresAt: challenge.expiresAt,
            acknowledgedAt: challenge.acknowledgedAt,
            resolvedAt: challenge.resolvedAt,
            effectStartsAt: challenge.effectStartsAt,
            effectExpiresAt: challenge.effectExpiresAt,
          },
        });
      }, SERIALIZABLE);
      return mapChallenge(row);
    } catch (error) {
      if (error instanceof TokenSpentError || isUniqueViolation(error)) {
        // The token was spent by a concurrent request (or the id collided).
        return null;
      }
      if (isSerializationFailure(error)) {
        throw apiErrors.conflict('Challenge could not be created, please retry');
      }
      throw error;
    }
  }

  async findChallenge(id: string): Promise<ChallengeRecord | null> {
    const row = await this.prisma.challenge.findUnique({ where: { id } });
    return row ? mapChallenge(row) : null;
  }

  async saveChallenge(challenge: ChallengeRecord): Promise<ChallengeRecord> {
    const row = await this.prisma.challenge.update({
      where: { id: challenge.id },
      data: {
        status: challenge.status,
        acknowledgedAt: challenge.acknowledgedAt,
        resolvedAt: challenge.resolvedAt,
        effectStartsAt: challenge.effectStartsAt,
        effectExpiresAt: challenge.effectExpiresAt,
      },
    });
    return mapChallenge(row);
  }
  /** Only one acknowledgement can win: the conditional update is the arbiter. */
  async resolvePendingChallenge(
    id: string,
    resolution: ChallengeResolution,
  ): Promise<ChallengeRecord | null> {
    const { count } = await this.prisma.challenge.updateMany({
      where: { id, status: 'pending' },
      data: {
        status: resolution.status,
        acknowledgedAt: resolution.acknowledgedAt,
        resolvedAt: resolution.resolvedAt,
        effectStartsAt: resolution.effectStartsAt,
        effectExpiresAt: resolution.effectExpiresAt,
      },
    });
    if (count === 0) return null;
    return this.findChallenge(id);
  }

  async listChallengesForTarget(
    userId: string,
    status: ChallengeStatus | undefined,
    offset: number,
    limit: number,
  ): Promise<{ items: ChallengeRecord[]; total: number }> {
    const where = { targetUserId: userId, ...(status === undefined ? {} : { status }) };
    const [rows, total] = await Promise.all([
      this.prisma.challenge.findMany({
        where,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: offset,
        take: limit,
      }),
      this.prisma.challenge.count({ where }),
    ]);
    return { items: rows.map(mapChallenge), total };
  }

  async countChallengesSentSince(userId: string, since: Date): Promise<number> {
    return this.prisma.challenge.count({
      where: { senderUserId: userId, createdAt: { gte: since } },
    });
  }

  async findLatestChallengeForTarget(targetUserId: string): Promise<ChallengeRecord | null> {
    const row = await this.prisma.challenge.findFirst({
      where: { targetUserId },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    });
    return row ? mapChallenge(row) : null;
  }

  async findPendingChallengeBetween(
    senderUserId: string,
    targetUserId: string,
  ): Promise<ChallengeRecord | null> {
    const row = await this.prisma.challenge.findFirst({
      where: { senderUserId, targetUserId, status: 'pending' },
    });
    return row ? mapChallenge(row) : null;
  }

  async countPendingChallengesForTarget(targetUserId: string): Promise<number> {
    return this.prisma.challenge.count({ where: { targetUserId, status: 'pending' } });
  }

  /**
   * Lazily expires unanswered challenges. Uses the same blocking statuses as the
   * inbox allowance so an expired inbox entry frees a slot immediately, matching
   * the memory adapter and the shared `expireOverdueChallenges` contract.
   */
  async expireOverdueChallenges(now: Date): Promise<number> {
    const { count } = await this.prisma.challenge.updateMany({
      where: { status: 'pending', expiresAt: { lte: now } },
      data: { status: 'expired', resolvedAt: now },
    });
    return count;
  }
}
