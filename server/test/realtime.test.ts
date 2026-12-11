import { createServer, type Server } from 'node:http';
import assert from 'node:assert/strict';
import test from 'node:test';
import { WebSocket } from 'ws';
import {
  COMPETITIVE_LIMITS,
  type ApiSuccess,
  type ChallengeDto,
  type SocketEvent,
  type SocketTicketDto,
} from '@sanmar/shared';
import { FakeClock } from '../src/clock.js';
import { buildApp } from '../src/app.js';
import { loadConfig } from '../src/config.js';
import { ForwardingEventTransport } from '../src/events/transport.js';
import { MemorySocketTicketStore, type SocketTicketStore } from '../src/events/tickets.js';
import { socketEvent, WebSocketEventTransport } from '../src/events/websocket.js';
import { createChallenge, mintChallengeToken } from './competitive-helpers.js';
import { auth, createAccount, createTestContext, json } from './helpers.js';

const START = new Date('2026-01-01T12:00:00.000Z');

type SocketPair = {
  transport: WebSocketEventTransport;
  port: number;
  close: () => Promise<void>;
};

/** Attaches a real socket server to a throwaway HTTP server on an ephemeral port. */
async function openSocketServer(
  tickets: SocketTicketStore,
  clock: FakeClock,
  authTimeoutMs?: number,
): Promise<SocketPair> {
  const server: Server = createServer();
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const port = (server.address() as { port: number }).port;
  const transport = new WebSocketEventTransport(server, {
    tickets,
    clock,
    ...(authTimeoutMs === undefined ? {} : { authTimeoutMs }),
  });
  return {
    transport,
    port,
    close: async () => {
      await transport.close();
      await new Promise<void>((resolve) => server.close(() => resolve()));
    },
  };
}

function waitFor(predicate: () => boolean, timeoutMs = 2_000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  return new Promise<void>((resolve, reject) => {
    const poll = (): void => {
      if (predicate()) return resolve();
      if (Date.now() > deadline) return reject(new Error('timed out waiting for condition'));
      setTimeout(poll, 5);
    };
    poll();
  });
}

function waitForClose(socket: WebSocket): Promise<number> {
  return new Promise<number>((resolve) => socket.once('close', (code) => resolve(code)));
}

async function connect(port: number): Promise<WebSocket> {
  const socket = new WebSocket(`ws://127.0.0.1:${port}/api/realtime`);
  socket.on('error', () => undefined);
  await new Promise<void>((resolve, reject) => {
    socket.once('open', () => resolve());
    socket.once('error', reject);
  });
  return socket;
}

async function mintTicket(
  app: Parameters<typeof createAccount>[0],
  token: string,
): Promise<SocketTicketDto> {
  const response = await app.inject({
    method: 'POST',
    url: '/api/realtime/ticket',
    headers: auth(token),
  });
  assert.equal(response.statusCode, 201, response.body);
  return json<ApiSuccess<SocketTicketDto>>(response).data;
}

test('POST /api/realtime/ticket requires auth and returns a short-lived ticket', async (t) => {
  const { app, clock } = await createTestContext();
  t.after(() => app.close());
  const player = await createAccount(app, 'rt_ticket');

  const anonymous = await app.inject({ method: 'POST', url: '/api/realtime/ticket' });
  assert.equal(anonymous.statusCode, 401, anonymous.body);

  const ticket = await mintTicket(app, player.token);
  assert.match(ticket.ticket, /^wst_[0-9a-f]{32}$/);
  assert.equal(
    ticket.expiresAt,
    new Date(clock.now().getTime() + COMPETITIVE_LIMITS.socketTicketTtlMs).toISOString(),
  );
  // Opaque: the ticket must not encode the player id.
  assert.equal(ticket.ticket.includes(player.userId), false);
});

test('a socket ticket is single use and expires', async () => {
  const clock = new FakeClock(START);
  const tickets = new MemorySocketTicketStore();
  const make = (id: string) => ({
    id,
    userId: 'usr_socket',
    createdAt: clock.now(),
    expiresAt: new Date(clock.now().getTime() + COMPETITIVE_LIMITS.socketTicketTtlMs),
    usedAt: null,
  });

  await tickets.createTicket(make('wst_once'));
  assert.equal((await tickets.consumeTicket('wst_once', clock.now()))?.userId, 'usr_socket');
  assert.equal(await tickets.consumeTicket('wst_once', clock.now()), null);

  await tickets.createTicket(make('wst_late'));
  clock.advanceMs(COMPETITIVE_LIMITS.socketTicketTtlMs);
  assert.equal(await tickets.consumeTicket('wst_late', clock.now()), null);
  assert.equal(await tickets.consumeTicket('wst_unknown', clock.now()), null);
});

test('the socket authenticates with the ticket and only receives its own events', async (t) => {
  const { app, clock } = await createTestContext();
  const pair = await openSocketServer(app.socketTickets, clock, 500);
  t.after(async () => {
    await pair.close();
    await app.close();
  });
  const player = await createAccount(app, 'rt_socket');
  const other = await createAccount(app, 'rt_socket2');
  const ticket = await mintTicket(app, player.token);

  const socket = await connect(pair.port);
  const frames: SocketEvent<unknown>[] = [];
  socket.on('message', (raw) => {
    frames.push(JSON.parse(raw.toString('utf8')) as SocketEvent<unknown>);
  });
  socket.send(JSON.stringify({ type: 'auth', ticket: ticket.ticket }));
  await waitFor(() => pair.transport.connectionCount === 1);
  await waitFor(() => frames.length >= 1);
  assert.equal(frames[0]?.type, 'ready');

  pair.transport.publish(
    other.userId,
    socketEvent('challenge:received', clock.now(), { challengeId: 'chl_other' }),
  );
  pair.transport.publish(
    player.userId,
    socketEvent('challenge:received', clock.now(), { challengeId: 'chl_own' }),
  );
  await waitFor(() => frames.length >= 2);

  assert.equal(frames.length, 2, 'the other player event must not be delivered');
  assert.equal(frames[1]?.type, 'challenge:received');
  assert.deepEqual(frames[1]?.data, { challengeId: 'chl_own' });
  assert.equal(frames[1]?.apiVersion, 1);
  assert.match(frames[1]?.eventId ?? '', /^evt_/);
  socket.close();
});

test('a spent ticket cannot open a second socket and a bad message is closed', async (t) => {
  const { app, clock } = await createTestContext();
  const pair = await openSocketServer(app.socketTickets, clock, 500);
  t.after(async () => {
    await pair.close();
    await app.close();
  });
  const player = await createAccount(app, 'rt_replay');
  const ticket = await mintTicket(app, player.token);

  const first = await connect(pair.port);
  first.send(JSON.stringify({ type: 'auth', ticket: ticket.ticket }));
  await waitFor(() => pair.transport.connectionCount === 1);

  const replay = await connect(pair.port);
  const replayClosed = waitForClose(replay);
  replay.send(JSON.stringify({ type: 'auth', ticket: ticket.ticket }));
  assert.equal(await replayClosed, 4401);
  assert.equal(pair.transport.connectionCount, 1);

  const malformed = await connect(pair.port);
  const malformedClosed = waitForClose(malformed);
  malformed.send(JSON.stringify({ type: 'hello' }));
  assert.equal(await malformedClosed, 4400);

  first.close();
});

test('a socket that never authenticates is closed after the grace period', async (t) => {
  const { app, clock } = await createTestContext();
  const pair = await openSocketServer(app.socketTickets, clock, 100);
  t.after(async () => {
    await pair.close();
    await app.close();
  });

  const silent = await connect(pair.port);
  const closed = waitForClose(silent);
  assert.equal(await closed, 4408);
  assert.equal(pair.transport.connectionCount, 0);
});

test('a second auth message cannot race an unfinished ticket lookup', async (t) => {
  const clock = new FakeClock(START);
  let release!: () => void;
  const gate = new Promise<void>((resolve) => { release = resolve; });
  const tickets = new MemorySocketTicketStore();
  await tickets.createTicket({ id: 'ticket_first', userId: 'first', createdAt: clock.now(), expiresAt: new Date(clock.now().getTime() + 30_000), usedAt: null });
  const delayed: SocketTicketStore = {
    createTicket: (ticket) => tickets.createTicket(ticket),
    deleteExpiredTickets: (now) => tickets.deleteExpiredTickets(now),
    consumeTicket: async (id, now) => { await gate; return tickets.consumeTicket(id, now); },
  };
  const pair = await openSocketServer(delayed, clock, 1000);
  t.after(async () => { release(); await pair.close(); });
  const socket = await connect(pair.port);
  const closed = waitForClose(socket);
  socket.send(JSON.stringify({ type: 'auth', ticket: 'ticket_first' }));
  socket.send(JSON.stringify({ type: 'auth', ticket: 'ticket_other' }));
  assert.equal(await closed, 4400);
  release();
  await new Promise((resolve) => setTimeout(resolve, 20));
  assert.equal(pair.transport.connectionCount, 0);
});

test('a challenge created over HTTP reaches the target socket', async (t) => {
  const clock = new FakeClock(START);
  const events = new ForwardingEventTransport();
  const app = await buildApp({ config: loadConfig({ NODE_ENV: 'test', RATE_LIMIT_MAX: '100000' }), clock, events });
  await app.ready();
  const pair = await openSocketServer(app.socketTickets, clock);
  events.target = pair.transport;
  t.after(async () => {
    await pair.close();
    await app.close();
  });
  const sender = await createAccount(app, 'rt_chs');
  const target = await createAccount(app, 'rt_cht');
  const ticket = await mintTicket(app, target.token);

  const socket = await connect(pair.port);
  const frames: SocketEvent<unknown>[] = [];
  socket.on('message', (raw) => {
    frames.push(JSON.parse(raw.toString('utf8')) as SocketEvent<unknown>);
  });
  socket.send(JSON.stringify({ type: 'auth', ticket: ticket.ticket }));
  await waitFor(() => pair.transport.connectionCount === 1);

  const challenge: ChallengeDto = await createChallenge(
    app,
    sender.token,
    await mintChallengeToken(app, sender.token),
    target.userId,
  );
  await waitFor(() => frames.length >= 2);

  assert.equal(frames[1]?.type, 'challenge:received');
  assert.deepEqual(frames[1]?.data, { challengeId: challenge.challengeId });
  socket.close();
});
