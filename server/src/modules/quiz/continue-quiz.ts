import { randomInt } from 'node:crypto';
import { Prisma, PrismaClient } from '@prisma/client';
import type { ContinueQuizDto, ContinueQuizReceipt } from '@sanmar/shared';
import type { AppConfig } from '../../config.js';
import { apiErrors } from '../../errors.js';
import { newId } from '../../ids.js';
import type { QuizQuestionRecord } from '../../store/competitive.js';

// Playtest proposal: three correct answers, 15 seconds each, one start/hour.
const REQUIRED = 3;
const TIME_MS = 15_000;
const WINDOW_MS = 60 * 60 * 1000;
type Status = ContinueQuizDto['status'];
type Attempt = { id: string; userId: string; sessionId: string; requestKey: string; questions: QuizQuestionRecord[]; answers: number[]; status: Status; startedAt: Date; expiresAt: Date; version: number; consumedAt: Date | null; consumeKey: string | null };

function view(item: Attempt, now: Date): ContinueQuizDto {
  const status = item.status === 'open' && now >= item.expiresAt ? 'expired' : item.status;
  const q = status === 'open' ? item.questions[item.answers.length] : undefined;
  return { attemptId: item.id, status, questionIndex: item.answers.length,
    question: q ? { questionId: q.id, category: q.category, difficulty: q.difficulty, prompt: q.prompt, options: q.options } : null,
    correctCount: item.answers.filter((answer, index) => item.questions[index]?.correctOptionIndex === answer).length, requiredCorrect: REQUIRED, expiresAt: item.expiresAt.toISOString() };
}

function advance(item: Attempt, index: number, option: number, now: Date): void {
  if (index < item.answers.length) {
    if (item.answers[index] !== option) throw apiErrors.conflict('Answer differs from the original');
    return;
  }
  if (item.status !== 'open' || now >= item.expiresAt) throw apiErrors.expired('Quiz is finished or expired');
  if (index !== item.answers.length) throw apiErrors.conflict('Question index is not current');
  const question = item.questions[index];
  if (!question) throw apiErrors.conflict('Quiz question is unavailable');
  item.answers.push(option);
  if (option !== question.correctOptionIndex) { item.status = 'failed'; return; }
  if (item.answers.length === REQUIRED) item.status = 'passed';
  else item.expiresAt = new Date(now.getTime() + TIME_MS);
}

export class ContinueQuizStore {
  private readonly items = new Map<string, Attempt>();
  private readonly db: PrismaClient | null;
  constructor(config: AppConfig) {
    this.db = config.store === 'prisma' ? new PrismaClient({ datasources: { db: { url: config.databaseUrl! } } }) : null;
  }
  async close(): Promise<void> { await this.db?.$disconnect(); }

  private async atomic<T>(userId: string, fn: (tx: Prisma.TransactionClient | null) => Promise<T>): Promise<T> {
    if (!this.db) return fn(null);
    try {
      return await this.db.$transaction(async tx => {
        await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${userId}, 0))::text`;
        return fn(tx);
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && (error.code === 'P2034' || error.code === 'P2002')) throw apiErrors.conflict('Concurrent quiz request; retry');
      throw error;
    }
  }

  private fromRow(row: { id: string; userId: string; sessionId: string; requestKey: string; questionIds: Prisma.JsonValue; answers: Prisma.JsonValue; status: string; startedAt: Date; expiresAt: Date; version: number; consumedAt: Date | null; consumeKey: string | null }): Attempt {
    return { id: row.id, userId: row.userId, sessionId: row.sessionId, requestKey: row.requestKey,
      questions: row.questionIds as unknown as QuizQuestionRecord[], answers: row.answers as number[], status: row.status as Status,
      startedAt: row.startedAt, expiresAt: row.expiresAt, version: row.version, consumedAt: row.consumedAt, consumeKey: row.consumeKey };
  }

  async start(userId: string, sessionId: string, key: string, bank: QuizQuestionRecord[], now: Date): Promise<ContinueQuizDto> {
    return this.atomic(userId, async tx => {
      const row = tx ? await tx.continueQuizAttempt.findUnique({ where: { userId_sessionId_requestKey: { userId, sessionId, requestKey: key } } }) : null;
      const existing = tx ? (row ? this.fromRow(row) : undefined) : [...this.items.values()].find(r => r.userId === userId && r.sessionId === sessionId && r.requestKey === key);
      if (existing) return view(existing, now);
      const cutoff = new Date(now.getTime() - WINDOW_MS);
      const recent = tx ? await tx.continueQuizAttempt.findFirst({ where: { userId, startedAt: { gt: cutoff } }, select: { id: true } }) : [...this.items.values()].find(r => r.userId === userId && r.startedAt > cutoff);
      if (recent) throw apiErrors.rateLimited('Continue quiz is limited to one start per hour');
      if (bank.length < REQUIRED) throw apiErrors.internal('Not enough quiz questions');
      const pool = [...bank];
      const questions: QuizQuestionRecord[] = [];
      while (questions.length < REQUIRED) questions.push(pool.splice(randomInt(pool.length), 1)[0]!);
      const attempt: Attempt = { id: newId('cqa'), userId, sessionId, requestKey: key, questions, answers: [], status: 'open', startedAt: now, expiresAt: new Date(now.getTime() + TIME_MS), version: 0, consumedAt: null, consumeKey: null };
      if (tx) await tx.continueQuizAttempt.create({ data: { id: attempt.id, userId, sessionId, requestKey: key, questionIds: questions as unknown as Prisma.InputJsonValue, answers: [], status: attempt.status, startedAt: now, expiresAt: attempt.expiresAt } });
      else this.items.set(attempt.id, attempt);
      return view(attempt, now);
    });
  }

  async get(userId: string, sessionId: string, attemptId: string, now: Date): Promise<ContinueQuizDto> {
    return this.atomic(userId, async tx => {
      const row = tx ? await tx.continueQuizAttempt.findUnique({ where: { id: attemptId } }) : null;
      const item = tx ? (row ? this.fromRow(row) : null) : this.items.get(attemptId) ?? null;
      if (!item) throw apiErrors.notFound('Continue quiz not found');
      if (item.userId !== userId || item.sessionId !== sessionId) throw apiErrors.forbidden();
      return view(item, now);
    });
  }

  async answer(userId: string, sessionId: string, attemptId: string, index: number, option: number, now: Date): Promise<ContinueQuizDto> {
    return this.atomic(userId, async tx => {
      const row = tx ? await tx.continueQuizAttempt.findUnique({ where: { id: attemptId } }) : null;
      const item = tx ? (row ? this.fromRow(row) : null) : this.items.get(attemptId) ?? null;
      if (!item) throw apiErrors.notFound('Continue quiz not found');
      if (item.userId !== userId || item.sessionId !== sessionId) throw apiErrors.forbidden();
      advance(item, index, option, now);
      if (tx) await tx.continueQuizAttempt.update({ where: { id: item.id }, data: { answers: item.answers, status: item.status, expiresAt: item.expiresAt, version: { increment: 1 } } });
      return view(item, now);
    });
  }

  /** Claim a passed attempt once. This does not establish authoritative lives. */
  async consume(userId: string, sessionId: string, attemptId: string, key: string, now: Date): Promise<ContinueQuizReceipt> {
    return this.atomic(userId, async tx => {
      const row = tx ? await tx.continueQuizAttempt.findUnique({ where: { id: attemptId } }) : null;
      const item = tx ? (row ? this.fromRow(row) : null) : this.items.get(attemptId) ?? null;
      if (!item) throw apiErrors.notFound('Continue quiz not found');
      if (item.userId !== userId || item.sessionId !== sessionId) throw apiErrors.forbidden();
      if (item.status !== 'passed') throw apiErrors.conflict('Quiz has not passed');
      if (item.consumeKey !== null && item.consumeKey !== key) throw apiErrors.conflict('Quiz has already been consumed');
      if (item.consumeKey === null) {
        if (tx) await tx.continueQuizAttempt.update({ where: { id: item.id }, data: { consumedAt: now, consumeKey: key, version: { increment: 1 } } });
        else { item.consumedAt = now; item.consumeKey = key; }
      }
      return { attemptId, consumed: true };
    });
  }
}
