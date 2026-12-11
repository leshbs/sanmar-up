import type { Server as HttpServer } from 'node:http';
import type { SocketEvent, SocketAuthMessage } from '@sanmar/shared';
import { WebSocketServer, type WebSocket } from 'ws';
import type { Clock } from '../clock.js';
import { newId } from '../ids.js';
import type { SocketTicketStore } from './tickets.js';
import type { EventTransport } from './transport.js';

export type WebSocketTransportOptions = {
  tickets: SocketTicketStore;
  clock: Clock;
  /** Milliseconds a socket may stay silent before the auth message arrives. */
  authTimeoutMs?: number;
};

const DEFAULT_AUTH_TIMEOUT_MS = 5_000;

/**
 * WebSocket adapter for `EventTransport`. The HTTP layer stays unaware of it:
 * services publish through the port and this class decides which socket gets the
 * frame.
 *
 * Handshake contract (KONTRAK-KERJA-DAN-INTEGRASI.md section 9):
 * 1. client `POST /api/realtime/ticket` and receives `{ ticket, expiresAt }`;
 * 2. client opens the socket and sends `{ type: 'auth', ticket }` as the first
 *    message (never the URL, so proxies and logs cannot leak it);
 * 3. the server answers `{ type: 'ready' }` or closes with `auth_failed`.
 *
 * Events are notifications, not state: delivery is at-most-once, so a client must
 * be able to refetch over HTTP after a reconnect or a missed frame.
 */
export class WebSocketEventTransport implements EventTransport {
  private readonly server: WebSocketServer;
  /** socket -> userId, only after a successful handshake. */
  private readonly listeners = new Map<WebSocket, string>();

  constructor(httpServer: HttpServer, private readonly options: WebSocketTransportOptions) {
    this.server = new WebSocketServer({
      server: httpServer,
      path: '/api/realtime',
      maxPayload: 4 * 1024,
    });
    this.server.on('connection', (socket) => this.handleConnection(socket));
  }

  /** Number of authenticated sockets, used by tests and health checks. */
  get connectionCount(): number {
    return this.listeners.size;
  }

  publish(userId: string, event: SocketEvent<unknown>): void {
    const frame = JSON.stringify(event);
    for (const [socket, owner] of this.listeners) {
      if (owner !== userId) continue;
      if (socket.readyState !== socket.OPEN) continue;
      socket.send(frame);
    }
  }

  async close(): Promise<void> {
    for (const socket of this.listeners.keys()) socket.close(1001, 'server shutting down');
    this.listeners.clear();
    await new Promise<void>((resolve) => this.server.close(() => resolve()));
  }

  private handleConnection(socket: WebSocket): void {
    const authTimeoutMs = this.options.authTimeoutMs ?? DEFAULT_AUTH_TIMEOUT_MS;
    let authenticating = false;
    const timer = setTimeout(() => {
      if (!this.listeners.has(socket)) socket.close(4408, 'auth_timeout');
    }, authTimeoutMs);
    timer.unref?.();

    socket.on('error', () => socket.terminate());

    socket.on('message', async (raw) => {
      const text = typeof raw === 'string' ? raw : raw.toString('utf8');
      const userId = this.listeners.get(socket);
      if (userId !== undefined) {
        // Clients have nothing to tell the server yet; ignored on purpose so a
        // chatty client cannot grow server state.
        return;
      }
      // Ticket consumption may be asynchronous. Do not permit multiple auth
      // messages to race, or a later ticket to change the socket's identity.
      if (authenticating) {
        socket.close(4400, 'invalid_message');
        return;
      }
      authenticating = true;

      let message: SocketAuthMessage;
      try {
        const parsed = JSON.parse(text) as { type?: unknown; ticket?: unknown };
        if (parsed.type !== 'auth' || typeof parsed.ticket !== 'string') {
          throw new Error('expected an auth message');
        }
        message = { type: 'auth', ticket: parsed.ticket };
      } catch {
        socket.close(4400, 'invalid_message');
        return;
      }

      let record;
      try {
        record = await this.options.tickets.consumeTicket(message.ticket, this.options.clock.now());
      } catch {
        socket.close(1011, 'auth_error');
        return;
      }
      if (socket.readyState !== socket.OPEN) return;
      if (!record) {
        socket.close(4401, 'auth_failed');
        return;
      }

      clearTimeout(timer);
      this.listeners.set(socket, record.userId);
      socket.on('close', () => this.listeners.delete(socket));
      socket.send(JSON.stringify({ type: 'ready', userId: record.userId, apiVersion: 1 }));
    });

    socket.on('close', () => {
      clearTimeout(timer);
      this.listeners.delete(socket);
    });
  }
}

/** Builds the `{ eventId, type, apiVersion, occurredAt, data }` frame. */
export function socketEvent(
  type: string,
  occurredAt: Date,
  data: unknown,
): SocketEvent<unknown> {
  return {
    eventId: newId('evt'),
    type,
    apiVersion: 1,
    occurredAt: occurredAt.toISOString(),
    data,
  };
}
