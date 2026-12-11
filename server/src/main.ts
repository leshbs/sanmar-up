import { existsSync } from 'node:fs';
import { config as loadEnv } from 'dotenv';
import { buildApp } from './app.js';
import { loadConfig } from './config.js';
import { WebSocketEventTransport } from './events/websocket.js';
import { ForwardingEventTransport } from './events/transport.js';

// Works whether the process starts in `server/` (npm workspace scripts) or the repo root.
for (const candidate of ['.env', '../.env']) {
  if (existsSync(candidate)) {
    loadEnv({ path: candidate });
    break;
  }
}

const config = loadConfig();
// Built first so `buildApp` can decorate the realtime transport from the start.
const realtime = { transport: null as WebSocketEventTransport | null };
const events = new ForwardingEventTransport();
const app = await buildApp({
  config,
  events,
});

try {
  await app.listen({ host: config.host, port: config.port });
} catch (error) {
  app.log.error(error);
  process.exit(1);
}

// The socket server attaches to the listening HTTP server, so it has to be created
// after `listen`. Events published before that point are simply not delivered;
// they are notifications, not state, so a client refetches over HTTP.
realtime.transport = new WebSocketEventTransport(app.server, {
  tickets: app.socketTickets,
  clock: app.clock,
});
events.target = realtime.transport;

async function shutdown(signal: string): Promise<void> {
  app.log.info({ signal }, 'shutting down');
  await realtime.transport?.close();
  await app.close();
  process.exit(0);
}

process.once('SIGINT', () => void shutdown('SIGINT'));
process.once('SIGTERM', () => void shutdown('SIGTERM'));
