import type { FastifyInstance } from 'fastify';
import {
  LIMITS,
  scoreParamsSchema,
  scoresQuerySchema,
  submitScoreSchema,
} from '@sanmar/shared';
import { apiErrors } from '../../errors.js';
import { decodeCursor, encodeCursor, idempotent, parse, send } from '../../http.js';
import { newId } from '../../ids.js';
import type { GameSessionRecord } from '../../store/types.js';
import { toScoreDto } from '../dto.js';

/**
 * Basic score-validation pass (contract section 8). It is deliberately not a
 * full replay simulation: it rejects obviously impossible submissions and lets
 * the rest through as `verified`. Stronger replay verification is a documented
 * follow-up (docs/adr/0002-score-verification.md).
 */
function basicVerification(
  session: GameSessionRecord,
  heightM: number,
  lastActionSeq: number,
): string | null {
  if (heightM < session.config.score.minHeightM) return 'HEIGHT_BELOW_MIN';
  if (heightM > session.config.maxHeightM) return 'HEIGHT_ABOVE_LIMIT';
  if (lastActionSeq > session.acceptedThroughSeq) return 'ACTION_SEQ_AHEAD';
  const plausibleMax =
    session.acceptedThroughSeq * session.config.score.maxHeightMPerAcceptedAction;
  if (heightM > plausibleMax) return 'HEIGHT_GROWTH_IMPLAUSIBLE';
  return null;
}

export async function scoreRoutes(app: FastifyInstance): Promise<void> {
  app.post('/api/scores', { preHandler: app.authenticate }, async (request, reply) => {
    const body = parse(submitScoreSchema, request.body);
    const userId = request.user!.id;

    const result = await idempotent(
      request,
      app.store,
      userId,
      app.clock.now(),
      app.config.idempotencyTtlSec * 1000,
      async () => {
        const session = await app.store.findSessionById(body.sessionId);
        if (!session) throw apiErrors.notFound('Session not found');
        if (session.userId !== userId) throw apiErrors.forbidden();
        if (session.status !== 'active') throw apiErrors.conflict('Session is not active');

        const now = app.clock.now();
        const violation = basicVerification(session, body.heightM, body.lastActionSeq);
        const created = await app.store.createScore({
          id: newId('scr'),
          userId,
          sessionId: session.id,
          rulesetId: session.rulesetId,
          heightM: body.heightM,
          achievedAt: now,
          achievedAtTick: body.achievedAtTick,
          lastActionSeq: body.lastActionSeq,
          status: 'pending',
          verifiedAt: null,
          rejectionCode: null,
        });

        if (violation !== null) {
          const rejected = await app.store.updateScore(created.id, {
            status: 'rejected',
            verifiedAt: null,
            rejectionCode: violation,
          });
          return { statusCode: 201, data: toScoreDto(rejected) };
        }

        const verified = await app.store.updateScore(created.id, {
          status: 'verified',
          verifiedAt: now,
          rejectionCode: null,
        });
        await app.store.setVerifiedPersonalBest(userId, verified.heightM);
        return { statusCode: 201, data: toScoreDto(verified) };
      },
    );
    return send(reply, result.data, result.statusCode);
  });

  app.get('/api/scores/:id', { preHandler: app.authenticate }, async (request, reply) => {
    const { id } = parse(scoreParamsSchema, request.params);
    const score = await app.store.findScoreById(id);
    if (!score) throw apiErrors.notFound('Score not found');
    if (score.userId !== request.user!.id) throw apiErrors.forbidden();
    return send(reply, toScoreDto(score));
  });

  app.get('/api/scores', { preHandler: app.authenticate }, async (request, reply) => {
    const query = parse(scoresQuerySchema, request.query);
    const all = await app.store.listScoresByUser(request.user!.id, query.sessionId);
    const offset = decodeCursor(query.cursor);
    const limit = query.limit ?? LIMITS.defaultPageLimit;
    const items = all.slice(offset, offset + limit).map(toScoreDto);
    const nextCursor = offset + limit < all.length ? encodeCursor(offset + limit) : null;
    return send(reply, { items, nextCursor });
  });
}
