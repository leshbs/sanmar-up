import type { FastifyInstance } from 'fastify';
import {
  answerQuizAttemptSchema,
  quizAttemptParamsSchema,
  startQuizAttemptSchema,
  continueQuizAnswerSchema,
  continueQuizParamsSchema,
  sessionParamsSchema,
  LIMITS,
} from '@sanmar/shared';
import { parse, send } from '../../http.js';
import { apiErrors } from '../../errors.js';
import { ContinueQuizStore } from './continue-quiz.js';
import { z } from 'zod';

export async function quizRoutes(app: FastifyInstance): Promise<void> {
  const continueQuizzes = new ContinueQuizStore(app.config);
  app.addHook('onClose', async () => continueQuizzes.close());

  const requireSession = async (id: string, userId: string): Promise<void> => {
    const session = await app.store.findSessionById(id);
    if (!session) throw apiErrors.notFound('Session not found');
    if (session.userId !== userId) throw apiErrors.forbidden();
    if (session.status !== 'active') throw apiErrors.conflict('Session is not active');
  };

  // This experiment records quiz results, not an authoritative life count.
  // It MUST NOT be used as competitive score or replay verification.
  app.post('/api/game/sessions/:id/continue-quiz', { preHandler: app.authenticate }, async (request, reply) => {
    const { id } = parse(sessionParamsSchema, request.params);
    parse(z.object({}).strict(), request.body ?? {});
    const rawKey = request.headers['idempotency-key'];
    const key = Array.isArray(rawKey) ? rawKey[0] : rawKey;
    if (!key || key.length > LIMITS.maxIdempotencyKeyLength) throw apiErrors.validation('A valid Idempotency-Key is required');
    const userId = request.user!.id;
    await requireSession(id, userId);
    return send(reply, await continueQuizzes.start(userId, id, key, await app.competitiveStore.listActiveQuizQuestions(), app.clock.now()), 201);
  });

  app.get('/api/game/sessions/:id/continue-quiz/:attemptId', { preHandler: app.authenticate }, async (request, reply) => {
    const { id, attemptId } = parse(continueQuizParamsSchema, request.params);
    const userId = request.user!.id;
    await requireSession(id, userId);
    return send(reply, await continueQuizzes.get(userId, id, attemptId, app.clock.now()));
  });

  app.post('/api/game/sessions/:id/continue-quiz/:attemptId/answer', { preHandler: app.authenticate }, async (request, reply) => {
    const { id, attemptId } = parse(continueQuizParamsSchema, request.params);
    const body = parse(continueQuizAnswerSchema, request.body);
    const userId = request.user!.id;
    await requireSession(id, userId);
    return send(reply, await continueQuizzes.answer(userId, id, attemptId, body.questionIndex, body.optionIndex, app.clock.now()));
  });
  app.post('/api/game/sessions/:id/continue-quiz/:attemptId/consume', { preHandler: app.authenticate }, async (request, reply) => {
    const { id, attemptId } = parse(continueQuizParamsSchema, request.params);
    parse(z.object({}).strict(), request.body ?? {});
    const rawKey = request.headers['idempotency-key'];
    const key = Array.isArray(rawKey) ? rawKey[0] : rawKey;
    if (!key || key.length > LIMITS.maxIdempotencyKeyLength) throw apiErrors.validation('A valid Idempotency-Key is required');
    const userId = request.user!.id;
    await requireSession(id, userId);
    return send(reply, await continueQuizzes.consume(userId, id, attemptId, key, app.clock.now()));
  });
  app.post('/api/quiz/attempts', { preHandler: app.authenticate }, async (request, reply) => {
    const body = parse(startQuizAttemptSchema, request.body ?? {});
    const attempt = await app.quiz.startAttempt(request.user!.id, body.category);
    return send(reply, attempt, 201);
  });

  app.get('/api/quiz/attempts/:id', { preHandler: app.authenticate }, async (request, reply) => {
    const { id } = parse(quizAttemptParamsSchema, request.params);
    return send(reply, await app.quiz.getAttempt(request.user!.id, id));
  });

  app.post('/api/quiz/attempts/:id/answer', { preHandler: app.authenticate }, async (request, reply) => {
    const { id } = parse(quizAttemptParamsSchema, request.params);
    const body = parse(answerQuizAttemptSchema, request.body);
    return send(reply, await app.quiz.answer(request.user!.id, id, body.optionIndex));
  });
}
