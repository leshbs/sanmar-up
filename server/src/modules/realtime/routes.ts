import type { FastifyInstance } from 'fastify';
import { COMPETITIVE_LIMITS, type SocketTicketDto } from '@sanmar/shared';
import { newId } from '../../ids.js';
import { send } from '../../http.js';

/**
 * Mints the single-use ticket used for the WebSocket handshake.
 *
 * The socket never carries the JWT: the URL would end up in proxy logs and in
 * browser history, so a short-lived ticket (30s) is exchanged instead. Tickets
 * are single use, so a leaked one is worthless after the first handshake.
 */
export async function realtimeRoutes(app: FastifyInstance): Promise<void> {
  app.post('/api/realtime/ticket', { preHandler: app.authenticate }, async (request, reply) => {
    const now = app.clock.now();
    const userId = request.user!.id;
    const ticket = await app.socketTickets.createTicket({
      id: newId('wst'),
      userId,
      createdAt: now,
      expiresAt: new Date(now.getTime() + COMPETITIVE_LIMITS.socketTicketTtlMs),
      usedAt: null,
    });

    const dto: SocketTicketDto = {
      ticket: ticket.id,
      expiresAt: ticket.expiresAt.toISOString(),
    };
    return send(reply, dto, 201);
  });
}
