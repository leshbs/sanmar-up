import type { FastifyInstance } from 'fastify';
import { powerUpParamsSchema } from '@sanmar/shared';
import { parse, send } from '../../http.js';

export async function powerUpRoutes(app: FastifyInstance): Promise<void> {
  app.get('/api/powerups', async (_request, reply) => {
    return send(reply, { items: app.powerUps.list() });
  });

  app.get('/api/powerups/:id', async (request, reply) => {
    const { id } = parse(powerUpParamsSchema, request.params);
    return send(reply, await app.powerUps.get(id));
  });

  app.get('/api/powerups/me/inventory', { preHandler: app.authenticate }, async (request, reply) => {
    return send(reply, await app.powerUps.inventory(request.user!.id));
  });

  app.post('/api/powerups/:id/activate', { preHandler: app.authenticate }, async (request, reply) => {
    const { id } = parse(powerUpParamsSchema, request.params);
    return send(reply, await app.powerUps.activate(request.user!.id, id), 201);
  });
}
