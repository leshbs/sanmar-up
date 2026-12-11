import test from 'node:test';
import assert from 'node:assert/strict';
import { SocketClient, isSocketEvent, type WebSocketLike } from '../src/online/SocketClient.js';

/** A stand-in for the browser WebSocket that records what the client sends. */
class FakeSocket implements WebSocketLike {
  readyState = 0;
  readonly sent: string[] = [];
  onopen: ((event: unknown) => void) | null = null;
  onmessage: ((event: { data: unknown }) => void) | null = null;
  onclose: ((event: { code: number; reason?: string }) => void) | null = null;
  onerror: ((event: unknown) => void) | null = null;
  closedWith: number | null = null;
  constructor(readonly url: string, private readonly sockets: FakeSocket[]) {
    sockets.push(this);
  }
  send(data: string): void {
    this.sent.push(data);
  }
  close(code = 1000): void {
    this.closedWith = code;
    this.readyState = 3;
  }
  /** Server behaviour: accept the handshake and answer `ready`. */
  accept(): void {
    this.readyState = 1;
    this.onopen?.({});
  }
  push(frame: unknown): void {
    this.onmessage?.({ data: JSON.stringify(frame) });
  }
  /** Server behaviour: drop the connection with a close code. */
  drop(code: number): void {
    this.readyState = 3;
    this.onclose?.({ code });
  }
}

function frame(eventId: string, type = 'challenge:received'): unknown {
  return {
    eventId,
    type,
    apiVersion: 1,
    occurredAt: '2026-01-04T10:00:00.000Z',
    data: { challengeId: 'chl_1' },
  };
}

function client(options: {
  ticketFails?: boolean;
  events?: unknown[];
  statuses?: string[];
  reconnects?: number;
  onReady?: (socket: FakeSocket) => void;
} = {}) {
  const sockets: FakeSocket[] = [];
  const received: unknown[] = [];
  const statuses = options.statuses ?? [];
  const tickets: string[] = [];
  let reconnectCalls = 0;
  const socketClient = new SocketClient({
    url: 'ws://test/api/realtime',
    tickets: {
      createSocketTicket: async () => {
        if (options.ticketFails) throw new Error('no ticket');
        const ticket = `wst_${tickets.length + 1}`;
        tickets.push(ticket);
        return { data: { ticket, expiresAt: new Date(Date.now() + 30_000).toISOString() } };
      },
    },
    onEvent: (event) => received.push(event),
    onStatus: (status) => statuses.push(status),
    onReconnect: () => {
      reconnectCalls += 1;
    },
    createSocket: (url) => {
      const socket = new FakeSocket(url, sockets);
      options.onReady?.(socket);
      return socket;
    },
    retryBaseMs: 5,
    retryMaxMs: 20,
  });
  return {
    socketClient,
    sockets,
    received,
    statuses,
    tickets,
    get reconnectCalls() {
      return reconnectCalls;
    },
  };
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 60));

const createClient = client;

test('the ticket is the first message and never part of the URL', async () => {
  const ctx = createClient();
  await ctx.socketClient.connect();
  const socket = ctx.sockets[0];
  assert.ok(socket);
  assert.equal(socket.url.includes('wst_'), false);
  socket.accept();
  assert.equal(socket.sent.length, 1);
  assert.deepEqual(JSON.parse(socket.sent[0]!), { type: 'auth', ticket: 'wst_1' });
  socket.push({ type: 'ready', userId: 'usr_1', apiVersion: 1 });
  assert.equal(ctx.socketClient.getStatus(), 'ready');
  assert.equal(ctx.reconnectCalls, 0);
  ctx.socketClient.disconnect();
});

test('the same eventId is delivered once', async () => {
  const ctx = createClient();
  await ctx.socketClient.connect();
  const socket = ctx.sockets[0]!;
  socket.accept();
  socket.push(frame('evt_1'));
  socket.push(frame('evt_1'));
  socket.push(frame('evt_2', 'challenge:resolved'));
  assert.equal(ctx.received.length, 2);
  assert.equal(ctx.received[0] && isSocketEvent(ctx.received[0] as never, 'challenge:received'), true);
  ctx.socketClient.disconnect();
});

test('a dropped connection re-handshakes with a fresh ticket and refetches', async () => {
  const ctx = createClient();
  await ctx.socketClient.connect();
  const first = ctx.sockets[0]!;
  first.accept();
  first.push({ type: 'ready', userId: 'usr_1', apiVersion: 1 });
  first.drop(1006);
  assert.equal(ctx.statuses.at(-1), 'reconnecting');
  await settle();
  assert.equal(ctx.sockets.length, 2);
  const second = ctx.sockets[1]!;
  second.accept();
  assert.deepEqual(JSON.parse(second.sent[0]!), { type: 'auth', ticket: 'wst_2' });
  second.push({ type: 'ready', userId: 'usr_1', apiVersion: 1 });
  assert.equal(ctx.reconnectCalls, 1);
  ctx.socketClient.disconnect();
});

test('an invalid message closes the client instead of looping', async () => {
  const ctx = createClient();
  await ctx.socketClient.connect();
  const socket = ctx.sockets[0]!;
  socket.accept();
  socket.drop(4400);
  await settle();
  assert.equal(ctx.socketClient.getStatus(), 'stopped');
  assert.equal(ctx.sockets.length, 1);
});

test('a rejected ticket is retried a bounded number of times', async () => {
  const ctx = createClient();
  await ctx.socketClient.connect();
  for (let attempt = 0; attempt < 3; attempt += 1) {
    await settle();
    const socket = ctx.sockets[attempt];
    assert.ok(socket, `attempt ${attempt} should open a socket`);
    socket.accept();
    socket.drop(4401);
  }
  assert.equal(ctx.socketClient.getStatus(), 'stopped');
  assert.equal(ctx.sockets.length, 3);
  assert.equal(ctx.reconnectCalls, 0);
});

test('without a ticket the client keeps retrying instead of throwing', async () => {
  const ctx = createClient({ ticketFails: true });
  await ctx.socketClient.connect();
  assert.equal(ctx.socketClient.getStatus(), 'reconnecting');
  ctx.socketClient.disconnect();
  assert.equal(ctx.socketClient.getStatus(), 'stopped');
});

test('disconnect stops retries', async () => {
  const ctx = createClient();
  await ctx.socketClient.connect();
  const socket = ctx.sockets[0]!;
  socket.accept();
  ctx.socketClient.disconnect();
  assert.equal(socket.closedWith, 1000);
  await settle();
  assert.equal(ctx.sockets.length, 1);
});