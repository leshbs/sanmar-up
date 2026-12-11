import type { FastifyInstance } from 'fastify';
import {
  answerQuizAttemptSchema,
  quizAttemptParamsSchema,
  startQuizAttemptSchema,
} from '@sanmar/shared';
import { parse, send } from '../../http.js';

export async function quizRoutes(app: FastifyInstance): Promise<void> {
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
