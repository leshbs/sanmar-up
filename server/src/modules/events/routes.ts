import type { FastifyInstance } from 'fastify';
import { eventParamsSchema, rewardParamsSchema } from '@sanmar/shared';
import { parse, send } from '../../http.js';

export async function eventRoutes(app: FastifyInstance): Promise<void> {
  app.get('/api/events', async (_request, reply) => {
    return send(reply, { items: app.gameEvents.list() });
  });

  app.get('/api/events/:id', async (request, reply) => {
    const { id } = parse(eventParamsSchema, request.params);
    return send(reply, await app.gameEvents.get(id));
  });

  app.get('/api/rewards', { preHandler: app.authenticate }, async (request, reply) => {
    return send(reply, { items: await app.gameEvents.listRewards(request.user!.id) });
  });

  app.post('/api/rewards/:id/claim', { preHandler: app.authenticate }, async (request, reply) => {
    const { id } = parse(rewardParamsSchema, request.params);
    return send(reply, await app.gameEvents.claim(request.user!.id, id));
  });
}
