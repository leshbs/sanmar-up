import { API_VERSION, type SocketEvent } from '@sanmar/shared';
import type { ApiClient } from './ApiClient.js';

export type SocketClientOptions = {
  api: ApiClient;
  /** Absolute ws: or wss: URL for /api/realtime. */
  url: string;
  onEvent: (event: SocketEvent<unknown>) => void;
  /** Refetch authoritative HTTP state after every successful connection. */
  onReady: () => void;
  createSocket?: (url: string) => WebSocket;
};

/** Notifications are at-most-once: onReady must reconcile state over HTTP. */
export class SocketClient {
  private socket: WebSocket | null = null;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private generation = 0;
  private failures = 0;
  private readonly seen = new Set<string>();

  constructor(private readonly options: SocketClientOptions) {}

  start(): void {
    if (this.generation % 2 === 1) return;
    const generation = ++this.generation;
    void this.connect(generation);
  }

  stop(): void {
    if (this.generation % 2 === 0) return;
    ++this.generation;
    if (this.timer !== null) clearTimeout(this.timer);
    this.timer = null;
    const socket = this.socket;
    this.socket = null;
    socket?.close();
    this.failures = 0;
    this.seen.clear();
  }

  private async connect(generation: number): Promise<void> {
    try {
      const { data } = await this.options.api.createSocketTicket();
      if (generation !== this.generation) return;
      const socket = (this.options.createSocket ?? ((url) => new WebSocket(url)))(this.options.url);
      this.socket = socket;
      let ready = false;
      socket.onopen = () => {
        if (generation === this.generation) socket.send(JSON.stringify({ type: 'auth', ticket: data.ticket }));
      };
      socket.onmessage = (message) => {
        if (generation !== this.generation || typeof message.data !== 'string') return;
        let frame: unknown;
        try { frame = JSON.parse(message.data); } catch { return; }
        if (!frame || typeof frame !== 'object') return;
        const value = frame as Record<string, unknown>;
        if (!ready && value.type === 'ready' && value.apiVersion === API_VERSION && typeof value.userId === 'string') {
          ready = true;
          this.failures = 0;
          this.options.onReady();
          return;
        }
        if (!ready || typeof value.eventId !== 'string' || typeof value.type !== 'string' ||
            value.apiVersion !== API_VERSION || typeof value.occurredAt !== 'string' || !('data' in value) ||
            this.seen.has(value.eventId)) return;
        this.seen.add(value.eventId);
        if (this.seen.size > 512) this.seen.delete(this.seen.values().next().value!);
        this.options.onEvent(frame as SocketEvent<unknown>);
      };
      socket.onerror = () => socket.close();
      socket.onclose = () => {
        if (this.socket === socket) this.socket = null;
        this.retry(generation);
      };
    } catch {
      this.retry(generation);
    }
  }

  private retry(generation: number): void {
    if (generation !== this.generation || this.timer !== null) return;
    const ceiling = Math.min(30_000, 1_000 * 2 ** Math.min(this.failures++, 5));
    const delay = Math.floor(ceiling * (0.5 + Math.random() * 0.5));
    this.timer = setTimeout(() => {
      this.timer = null;
      void this.connect(generation);
    }, delay);
  }
}
