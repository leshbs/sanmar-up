import type { FastifyInstance, FastifyRequest } from 'fastify';
import {
  ackChallengeSchema,
  challengeInboxQuerySchema,
  challengeParamsSchema,
  createChallengeSchema,
} from '@sanmar/shared';
import { idempotent, parse, send } from '../../http.js';

/**
 * Idempotency keys are scoped per concrete challenge so one key cannot replay
 * a response onto a different challenge (same rule as D4's per-session scope).
 */
function scopedIdempotentKey(request: FastifyRequest, challengeId: string): FastifyRequest {
  const raw = request.headers['idempotency-key'];
  if (raw === undefined) return request;
  const key = Array.isArray(raw) ? raw[0] : raw;
  if (!key || key.length === 0) return request;
  return Object.assign(Object.create(request), {
    headers: { ...request.headers, 'idempotency-key': `${challengeId}:${key}` },
  }) as FastifyRequest;
}

export async function challengeRoutes(app: FastifyInstance): Promise<void> {
  app.get('/api/challenges/inbox', { preHandler: app.authenticate }, async (request, reply) => {
    const query = parse(challengeInboxQuerySchema, request.query);
    return send(reply, await app.challenges.inbox(request.user!.id, query));
  });

  app.post('/api/challenges', { preHandler: app.authenticate }, async (request, reply) => {
    const body = parse(createChallengeSchema, request.body);
    const user = request.user!;
    const result = await idempotent(
      request,
      app.store,
      user.id,
      app.clock.now(),
      app.config.idempotencyTtlSec * 1000,
      async () => {
        const challenge = await app.challenges.create({ id: user.id }, body);
        return { statusCode: 201, data: challenge };
      },
    );
    return send(reply, result.data, result.statusCode);
  });

  app.get('/api/challenges/:id', { preHandler: app.authenticate }, async (request, reply) => {
    const { id } = parse(challengeParamsSchema, request.params);
    return send(reply, await app.challenges.get(request.user!.id, id));
  });

  app.post('/api/challenges/:id/ack', { preHandler: app.authenticate }, async (request, reply) => {
    const { id } = parse(challengeParamsSchema, request.params);
    const body = parse(ackChallengeSchema, request.body);
    const user = request.user!;
    const result = await idempotent(
      scopedIdempotentKey(request, id),
      app.store,
      user.id,
      app.clock.now(),
      app.config.idempotencyTtlSec * 1000,
      async () => {
        const challenge = await app.challenges.ack(user.id, id, body.outcome);
        return { statusCode: 200, data: challenge };
      },
    );
    return send(reply, result.data, result.statusCode);
  });
}
