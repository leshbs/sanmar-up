import type { FastifyInstance } from 'fastify';
import {
  DEFAULT_RULESET_ID,
  getRuleset,
  leaderboardMeQuerySchema,
  leaderboardQuerySchema,
  LIMITS,
} from '@sanmar/shared';
import { apiErrors } from '../../errors.js';
import { decodeCursor, encodeCursor, parse, send } from '../../http.js';
import { buildRanking, toLeaderboardEntry } from './service.js';

function resolveRulesetId(requested: string | undefined): string {
  const rulesetId = requested ?? DEFAULT_RULESET_ID;
  if (!getRuleset(rulesetId)) throw apiErrors.validation(`Unknown rulesetId: ${rulesetId}`);
  return rulesetId;
}

export async function leaderboardRoutes(app: FastifyInstance): Promise<void> {
  app.get('/api/leaderboard/global', { preHandler: app.authenticate }, async (request, reply) => {
    const query = parse(leaderboardQuerySchema, request.query);
    const rulesetId = resolveRulesetId(query.rulesetId);
    const window = query.window ?? 'all_time';
    const ranking = await buildRanking(app.store, rulesetId, window, app.clock.now());
    const offset = decodeCursor(query.cursor);
    const limit = query.limit ?? LIMITS.defaultPageLimit;
    const page = ranking.slice(offset, offset + limit);
    const items = await Promise.all(
      page.map((row) => toLeaderboardEntry(app.store, rulesetId, row)),
    );
    const nextCursor = offset + limit < ranking.length ? encodeCursor(offset + limit) : null;
    return send(reply, { items, nextCursor });
  });

  app.get('/api/leaderboard/me', { preHandler: app.authenticate }, async (request, reply) => {
    const query = parse(leaderboardMeQuerySchema, request.query);
    const rulesetId = resolveRulesetId(query.rulesetId);
    const window = query.window ?? 'all_time';
    const ranking = await buildRanking(app.store, rulesetId, window, app.clock.now());
    const row = ranking.find((entry) => entry.score.userId === request.user!.id) ?? null;
    return send(reply, {
      entry: row ? await toLeaderboardEntry(app.store, rulesetId, row) : null,
    });
  });
}
