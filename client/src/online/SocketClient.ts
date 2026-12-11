import type { SocketEvent, SocketEventPayloads, SocketEventType } from '@sanmar/shared';

/**
 * Realtime notifications for one account.
 *
 * Handshake (contract section 9): the access token never reaches the URL, so the
 * client mints a single-use ticket over HTTP and sends it as the first message.
 * The server answers `{ type: 'ready' }` and then pushes events.
 *
 * Delivery is at-most-once: an event that arrives while the socket is down is
 * lost, so every `onEvent` handler is expected to refetch over HTTP. The client
 * therefore calls `onReady` after every successful handshake and dedupes by
 * `eventId`, because a reconnect can replay a frame.
 */

export type SocketTicketSource = {
  createSocketTicket(): Promise<{ data: { ticket: string; expiresAt: string } }>;
};

export type SocketClientOptions = {
  /** Absolute ws URL, e.g. `ws://localhost:3000/api/realtime`. */
  url: string;
  api: SocketTicketSource;
  onEvent: (event: SocketEvent<unknown>) => void;
  onStatus?: (status: SocketStatus) => void;
  /** Called after every successful handshake, so the first connect can refetch too. */
  onReady?: () => void;
  /** Injected for tests; defaults to the global WebSocket. */
  createSocket?: (url: string) => WebSocketLike;
  /** Reconnect backoff, capped. */
  retryBaseMs?: number;
  retryMaxMs?: number;
  /** After this many failed handshakes the client stops until `start()`. */
  maxFailedHandshakes?: number;
  /** How many recent `eventId`s to remember for dedupe. */
  seenLimit?: number;
  now?: () => number;
};

export type SocketStatus = 'idle' | 'connecting' | 'ready' | 'reconnecting' | 'stopped';

/** The subset of the browser WebSocket API this client uses. */
export interface WebSocketLike {
  readyState: number;
  send(data: string): void;
  close(code?: number, reason?: string): void;
  onopen: ((event: unknown) => void) | null;
  onmessage: ((event: { data: unknown }) => void) | null;
  onclose: ((event: { code: number; reason?: string }) => void) | null;
  onerror: ((event: unknown) => void) | null;
}

const OPEN = 1;
/** Server close codes from `WebSocketEventTransport`. */
const AUTH_FAILED = 4401;
const INVALID_MESSAGE = 4400;
const AUTH_TIMEOUT = 4408;

export class SocketClient {
  private socket: WebSocketLike | null = null;
  private status: SocketStatus = 'idle';
  private readonly seen = new Set<string>();
  private failedHandshakes = 0;
  private reconnects = 0;
  private retryTimer: ReturnType<typeof setTimeout> | null = null;
  private disposed = false;

  constructor(private readonly options: SocketClientOptions) {}

  getStatus(): SocketStatus {
    return this.status;
  }

  /** Counts only the re-handshakes; `onReady` already fires on the first one. */
  get reconnectCount(): number {
    return this.reconnects;
  }

  async start(): Promise<void> {
    if (this.disposed) return;
    this.failedHandshakes = 0;
    await this.handshake();
  }

  stop(): void {
    this.disposed = true;
    this.clearRetry();
    this.setStatus('stopped');
    const socket = this.socket;
    this.socket = null;
    if (socket && socket.readyState === OPEN) socket.close(1000, 'client closing');
  }

  private async handshake(): Promise<void> {
    this.clearRetry();
    this.setStatus(this.reconnects > 0 ? 'reconnecting' : 'connecting');

    // Get the socket first: a transport that throws (or a runtime without
    // WebSocket) must not burn a single-use ticket on every retry.
    const createSocket = this.options.createSocket ?? defaultCreateSocket;
    let socket: WebSocketLike;
    try {
      socket = createSocket(this.options.url);
    } catch {
      this.scheduleRetry();
      return;
    }

    let ticket: string;
    try {
      ticket = (await this.options.api.createSocketTicket()).data.ticket;
    } catch {
      // No ticket means no handshake; the HTTP layer is down too, so the
      // caller's own retry/refresh logic decides what happens next.
      closeQuietly(socket);
      this.scheduleRetry();
      return;
    }

    this.socket = socket;
    socket.onopen = () => socket.send(JSON.stringify({ type: 'auth', ticket }));
    socket.onerror = () => socket.close();
    socket.onmessage = (message) => this.handleMessage(message.data);
    socket.onclose = (event) => this.handleClose(event?.code ?? 1000);
  }

  private handleMessage(raw: unknown): void {
    let frame: unknown;
    try {
      frame = JSON.parse(typeof raw === 'string' ? raw : String(raw));
    } catch {
      return;
    }
    if (typeof frame !== 'object' || frame === null) return;
    const parsed = frame as { type?: unknown; eventId?: unknown };
    if (parsed.type === 'ready') {
      this.failedHandshakes = 0;
      this.setStatus('ready');
      this.options.onReady?.();
      return;
    }
    if (typeof parsed.type !== 'string' || typeof parsed.eventId !== 'string') return;
    this.emit(parsed as SocketEvent<unknown>);
  }

  private emit(event: SocketEvent<unknown>): void {
    if (this.seen.has(event.eventId)) return;
    this.seen.add(event.eventId);
    const limit = this.options.seenLimit ?? 500;
    while (this.seen.size > limit) {
      const oldest = this.seen.values().next().value;
      if (oldest === undefined) break;
      this.seen.delete(oldest);
    }
    this.options.onEvent(event);
  }

  /** Any close that is not a deliberate `stop()` means the link dropped. */
  private handleClose(code: number): void {
    this.socket = null;
    if (this.disposed) return;
    // 4400 means this client sent garbage, which is a bug, so stop instead of
    // looping. 4401/4408 mean the ticket was rejected: retry with a fresh one.
    if (code === INVALID_MESSAGE) {
      this.setStatus('stopped');
      return;
    }
    if (code === AUTH_FAILED || code === AUTH_TIMEOUT) this.failedHandshakes += 1;
    const max = this.options.maxFailedHandshakes ?? 3;
    if (this.failedHandshakes >= max) {
      this.setStatus('stopped');
      return;
    }
    this.scheduleRetry();
  }

  private scheduleRetry(): void {
    if (this.disposed || this.retryTimer !== null) {
      if (!this.disposed) this.setStatus('reconnecting');
      return;
    }
    const base = this.options.retryBaseMs ?? 1_000;
    const max = this.options.retryMaxMs ?? 30_000;
    const attempt = this.reconnects;
    const delay = Math.min(base * 2 ** attempt, max);
    this.setStatus('reconnecting');
    this.retryTimer = setTimeout(() => {
      this.retryTimer = null;
      this.reconnects += 1;
      void this.handshake();
    }, delay);
    this.retryTimer.unref?.();
  }

  private clearRetry(): void {
    if (this.retryTimer !== null) {
      clearTimeout(this.retryTimer);
      this.retryTimer = null;
    }
  }

  private setStatus(status: SocketStatus): void {
    if (this.status === status) return;
    this.status = status;
    this.options.onStatus?.(status);
  }
}

/** A socket that never authenticated must be dropped without a handshake. */
function closeQuietly(socket: WebSocketLike): void {
  try {
    socket.close();
  } catch {
    // Already gone; nothing to clean up.
  }
}

function defaultCreateSocket(url: string): WebSocketLike {  const Socket = (globalThis as { WebSocket?: new (url: string) => WebSocketLike }).WebSocket;
  if (!Socket) throw new Error('WebSocket is not available in this environment');
  return new Socket(url);
}

/** Typed helper so a caller can switch on `event.type` without casting. */
export function isSocketEvent<T extends SocketEventType>(
  event: SocketEvent<unknown>,
  type: T,
): event is SocketEvent<SocketEventPayloads[T]> {
  return event.type === type;
}