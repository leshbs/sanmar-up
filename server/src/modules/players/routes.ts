import type { FastifyInstance } from 'fastify';
import { playerParamsSchema, type PlayerProfileDto } from '@sanmar/shared';
import { apiErrors } from '../../errors.js';
import { parse, send } from '../../http.js';
import { toTowerSnapshotDto } from '../dto.js';

export async function playerRoutes(app: FastifyInstance): Promise<void> {
  app.get('/api/player/profile', { preHandler: app.authenticate }, async (request, reply) => {
    const user = await app.store.findUserById(request.user!.id);
    if (!user) throw apiErrors.unauthenticated();
    const profile: PlayerProfileDto = {
      userId: user.id,
      username: user.username,
      avatarUrl: user.avatarUrl,
      verifiedPersonalBestM: user.verifiedPersonalBestM,
    };
    return send(reply, profile);
  });

  app.get('/api/player/:id/tower', { preHandler: app.authenticate }, async (request, reply) => {
    const { id } = parse(playerParamsSchema, request.params);
    const snapshot = await app.store.getSnapshotByUserId(id);
    return send(reply, { snapshot: snapshot ? toTowerSnapshotDto(snapshot) : null });
  });
}
