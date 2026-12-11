import { randomInt } from 'node:crypto';
import {
  COMPETITIVE_LIMITS,
  type AnswerQuizAttemptDto,
  type QuizAttemptDto,
  type QuizCategory,
  type QuizOptionIndex,
  type QuizQuestionDto,
} from '@sanmar/shared';
import type { Clock } from '../../clock.js';
import { apiErrors } from '../../errors.js';
import { newId } from '../../ids.js';
import type {
  CompetitiveStore,
  QuizAttemptRecord,
  QuizQuestionRecord,
} from '../../store/competitive.js';

function toQuestionDto(question: QuizQuestionRecord): QuizQuestionDto {
  return {
    questionId: question.id,
    category: question.category,
    difficulty: question.difficulty,
    prompt: question.prompt,
    options: [question.options[0], question.options[1], question.options[2], question.options[3]],
  };
}

function toAttemptDto(attempt: QuizAttemptRecord, question: QuizQuestionRecord): QuizAttemptDto {
  return {
    attemptId: attempt.id,
    status: attempt.status,
    question: toQuestionDto(question),
    startedAt: attempt.startedAt.toISOString(),
    expiresAt: attempt.expiresAt.toISOString(),
    answeredAt: attempt.answeredAt === null ? null : attempt.answeredAt.toISOString(),
    chosenOptionIndex: attempt.chosenOptionIndex,
    // The answer is revealed only once the attempt is answered.
    correct: attempt.status === 'answered' ? attempt.correct : null,
  };
}

/**
 * Quiz attempt lifecycle: open -> answered | expired. A correct answer mints a
 * single-use challenge token; the correct option never appears in a question
 * payload, so a client cannot cheat by reading the response.
 */
export class QuizService {
  constructor(
    private readonly store: CompetitiveStore,
    private readonly clock: Clock,
  ) {}

  async startAttempt(userId: string, category?: QuizCategory): Promise<QuizAttemptDto> {
    const now = this.clock.now();
    const open = await this.store.findOpenQuizAttempt(userId, now);
    if (open) {
      throw apiErrors.conflict('An open quiz attempt already exists', {
        attemptId: open.id,
        expiresAt: open.expiresAt.toISOString(),
      });
    }

    const since = new Date(now.getTime() - 60 * 60 * 1000);
    const attemptsLastHour = await this.store.countQuizAttemptsSince(userId, since);
    if (attemptsLastHour >= COMPETITIVE_LIMITS.quiz.maxAttemptsPerHour) {
      throw apiErrors.rateLimited('Quiz attempt limit reached, try again later');
    }

    const questions = (await this.store.listActiveQuizQuestions()).filter(
      (question) => category === undefined || question.category === category,
    );
    if (questions.length === 0) {
      throw apiErrors.notFound('No quiz question is available for that category');
    }

    // Avoid repeating recently served questions; fall back to the whole pool
    // when the player has already seen every question in the category.
    const recent = new Set(
      await this.store.recentQuizQuestionIds(userId, COMPETITIVE_LIMITS.quiz.recentQuestionWindow),
    );
    const fresh = questions.filter((question) => !recent.has(question.id));
    const pool = fresh.length > 0 ? fresh : questions;
    const question = pool[randomInt(pool.length)]!;

    // The adapter re-checks the open-attempt rule and the hourly quota inside one
    // transaction, so a burst of requests cannot create two attempts.
    const attempt = await this.store.createQuizAttempt(
      {
        id: newId('qat'),
        userId,
        questionId: question.id,
        status: 'open',
        startedAt: now,
        expiresAt: new Date(now.getTime() + COMPETITIVE_LIMITS.quiz.attemptTtlMs),
        answeredAt: null,
        chosenOptionIndex: null,
        correct: null,
      },
      { windowStart: since, maxPerHour: COMPETITIVE_LIMITS.quiz.maxAttemptsPerHour },
    );

    return toAttemptDto(attempt, question);
  }

  async getAttempt(userId: string, attemptId: string): Promise<QuizAttemptDto> {
    const now = this.clock.now();
    const { attempt, question } = await this.requireAttempt(userId, attemptId, now);
    return toAttemptDto(attempt, question);
  }

  async answer(
    userId: string,
    attemptId: string,
    optionIndex: QuizOptionIndex,
  ): Promise<AnswerQuizAttemptDto> {
    const now = this.clock.now();
    const { attempt, question } = await this.requireAttempt(userId, attemptId, now);

    if (attempt.status === 'answered') {
      throw apiErrors.conflict('Quiz attempt has already been answered', {
        answeredAt: attempt.answeredAt === null ? null : attempt.answeredAt.toISOString(),
      });
    }
    if (attempt.status === 'expired') {
      throw apiErrors.expired('Quiz attempt has expired');
    }

    const correct = question.correctOptionIndex === optionIndex;
    // Atomic: only an attempt that is still open can be answered, so a double
    // submit can never overwrite an answer or mint a second token.
    const answered = await this.store.confirmQuizAttempt({
      ...attempt,
      status: 'answered',
      answeredAt: now,
      chosenOptionIndex: optionIndex,
      correct,
    });
    if (!answered) throw apiErrors.conflict('Quiz attempt has already been answered');

    let token: { id: string; expiresAt: Date } | null = null;
    if (correct) {
      const created = await this.store.createChallengeToken({
        id: newId('ctk'),
        userId,
        attemptId: attempt.id,
        createdAt: now,
        expiresAt: new Date(now.getTime() + COMPETITIVE_LIMITS.challenge.tokenTtlMs),
        usedAt: null,
      });
      token = { id: created.id, expiresAt: created.expiresAt };
    }

    return {
      attemptId: answered.id,
      status: 'answered',
      correct,
      correctOptionIndex: question.correctOptionIndex,
      answeredAt: now.toISOString(),
      challengeToken: token === null ? null : token.id,
      challengeTokenExpiresAt: token === null ? null : token.expiresAt.toISOString(),
    };
  }

  /** Loads an attempt and lazily expires an open attempt whose TTL passed. */
  private async requireAttempt(
    userId: string,
    attemptId: string,
    now: Date,
  ): Promise<{ attempt: QuizAttemptRecord; question: QuizQuestionRecord }> {
    const attempt = await this.store.findQuizAttempt(attemptId);
    if (!attempt) throw apiErrors.notFound('Quiz attempt not found');
    if (attempt.userId !== userId) throw apiErrors.forbidden();

    const question = await this.store.findQuizQuestion(attempt.questionId);
    if (!question) throw apiErrors.internal('Quiz question is missing');

    if (attempt.status === 'open' && now.getTime() >= attempt.expiresAt.getTime()) {
      const expired = await this.store.saveQuizAttempt({ ...attempt, status: 'expired' });
      return { attempt: expired, question };
    }

    return { attempt, question };
  }
}
