import type { FastifyInstance } from 'fastify';
import {
  actionsSchema,
  cloneRulesetConfig,
  createSessionSchema,
  finishSessionSchema,
  getRuleset,
  GAME_ENGINE_VERSION,
  LIMITS,
  sessionParamsSchema,
  towerSnapshotSchema,
  validateActiveChunk,
  type ActionKind,
} from '@sanmar/shared';
import { apiErrors } from '../../errors.js';
import { idempotent, parse, send } from '../../http.js';
import { newId, newSeed } from '../../ids.js';
import type { ActionRecord } from '../../store/types.js';
import { toSessionDto } from '../dto.js';

export async function sessionRoutes(app: FastifyInstance): Promise<void> {
  app.post('/api/game/sessions', { preHandler: app.authenticate }, async (request, reply) => {
    const body = parse(createSessionSchema, request.body);
    const userId = request.user!.id;

    const result = await idempotent(
      request,
      app.store,
      userId,
      app.clock.now(),
      app.config.idempotencyTtlSec * 1000,
      async () => {
        const ruleset = getRuleset(body.rulesetId);
        if (!ruleset) throw apiErrors.validation(`Unknown rulesetId: ${body.rulesetId}`);
        const existing = await app.store.findActiveSessionByUser(userId);
        if (existing) {
          throw apiErrors.conflict('An online session is already active for this player', {
            sessionId: existing.id,
          });
        }
        const now = app.clock.now();
        const created = await app.store.createSession({
          id: newId('ses'),
          userId,
          engineVersion: GAME_ENGINE_VERSION,
          rulesetId: ruleset.rulesetId,
          rulesetVersion: ruleset.rulesetVersion,
          seed: newSeed(),
          status: 'active',
          startedAt: now,
          finishedAt: null,
          acceptedThroughSeq: 0,
          config: cloneRulesetConfig(ruleset.config),
        });
        return { statusCode: 201, data: toSessionDto(created) };
      },
    );
    return send(reply, result.data, result.statusCode);
  });

  app.get('/api/game/sessions/active', { preHandler: app.authenticate }, async (request, reply) => {
    const session = await app.store.findActiveSessionByUser(request.user!.id);
    return send(reply, {
      session: session
        ? {
            sessionId: session.id,
            engineVersion: session.engineVersion,
            rulesetId: session.rulesetId,
            rulesetVersion: session.rulesetVersion,
            startedAt: session.startedAt.toISOString(),
            acceptedThroughSeq: session.acceptedThroughSeq,
          }
        : null,
    });
  });

  app.post(
    '/api/game/sessions/:id/finish',
    { preHandler: app.authenticate },
    async (request, reply) => {
      const { id } = parse(sessionParamsSchema, request.params);
      const body = parse(finishSessionSchema, request.body);
      const userId = request.user!.id;

      const result = await idempotent(
        request,
        app.store,
        userId,
        app.clock.now(),
        app.config.idempotencyTtlSec * 1000,
        async () => {
          const session = await app.store.findSessionById(id);
          if (!session) throw apiErrors.notFound('Session not found');
          if (session.userId !== userId) throw apiErrors.forbidden();
          const finished = await app.store.finishSession(id, app.clock.now(), body.lastActionSeq);
          return {
            statusCode: 200,
            data: {
              sessionId: finished.id,
              status: 'finished' as const,
              finishedAt: (finished.finishedAt ?? app.clock.now()).toISOString(),
            },
          };
        },
      );
      return send(reply, result.data, result.statusCode);
    },
  );

  app.post(
    '/api/game/sessions/:id/actions',
    { preHandler: app.authenticate },
    async (request, reply) => {
      const { id } = parse(sessionParamsSchema, request.params);
      const body = parse(actionsSchema, request.body);
      const userId = request.user!.id;

      let previousSeq = -1;
      for (const action of body.actions) {
        if (action.seq <= previousSeq) {
          throw apiErrors.validation('actions must be strictly increasing by seq');
        }
        previousSeq = action.seq;
      }

      const result = await idempotent(
        request,
        app.store,
        userId,
        app.clock.now(),
        app.config.idempotencyTtlSec * 1000,
        async () => {
          const session = await app.store.findSessionById(id);
          if (!session) throw apiErrors.notFound('Session not found');
          if (session.userId !== userId) throw apiErrors.forbidden();
          if (session.status !== 'active') throw apiErrors.conflict('Session is not active');

          for (const action of body.actions) {
            if (!session.config.allowedActionKinds.includes(action.kind as ActionKind)) {
              throw apiErrors.validation(`Action kind is not allowed by this ruleset: ${action.kind}`);
            }
          }

          const now = app.clock.now();
          const records: ActionRecord[] = body.actions.map((action) => ({
            sessionId: id,
            seq: action.seq,
            tick: action.tick,
            kind: action.kind,
            payload: action.payload,
            createdAt: now,
          }));
          const acceptedThroughSeq = await app.store.appendActions(id, records);
          return { statusCode: 200, data: { acceptedThroughSeq } };
        },
      );
      return send(reply, result.data, result.statusCode);
    },
  );

  app.put(
    '/api/game/sessions/:id/tower',
    { preHandler: app.authenticate },
    async (request, reply) => {
      const { id } = parse(sessionParamsSchema, request.params);
      const body = parse(towerSnapshotSchema, request.body);
      const userId = request.user!.id;

      const result = await idempotent(
        request,
        app.store,
        userId,
        app.clock.now(),
        app.config.idempotencyTtlSec * 1000,
        async () => {
          const session = await app.store.findSessionById(id);
          if (!session) throw apiErrors.notFound('Session not found');
          if (session.userId !== userId) throw apiErrors.forbidden();
          if (session.status !== 'active') throw apiErrors.conflict('Session is not active');

          if (
            body.rulesetId !== session.rulesetId ||
            body.rulesetVersion !== session.rulesetVersion
          ) {
            throw apiErrors.conflict('Snapshot ruleset does not match the pinned session ruleset');
          }
          if (body.currentHeightM > session.config.maxHeightM) {
            throw apiErrors.validation('currentHeightM exceeds the ruleset maximum');
          }
          if (body.totalBlockCount > session.config.maxBlocksPerTower) {
            throw apiErrors.validation('totalBlockCount exceeds the ruleset maximum');
          }
          const chunk = validateActiveChunk(
            body.activeChunk,
            body.currentHeightM,
            session.config.chunkHeightM,
            LIMITS.maxSnapshotBlocks,
          );
          if (!chunk.ok) throw apiErrors.validation(`Invalid activeChunk: ${chunk.reason}`);

          const saved = await app.store.saveSnapshot({
            userId,
            sessionId: id,
            rulesetId: body.rulesetId,
            rulesetVersion: body.rulesetVersion,
            currentHeightM: body.currentHeightM,
            totalBlockCount: body.totalBlockCount,
            clientRevision: body.clientRevision,
            activeChunk: body.activeChunk,
          });
          return {
            statusCode: 200,
            data: { revision: saved.revision, updatedAt: saved.updatedAt.toISOString() },
          };
        },
      );
      return send(reply, result.data, result.statusCode);
    },
  );
}
