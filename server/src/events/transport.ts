import type { SocketEvent } from '@sanmar/shared';

export type PublishedEvent = {
  userId: string;
  event: SocketEvent<unknown>;
};

/**
 * Outbound realtime port. `MemoryEventTransport` is the fake used by tests and
 * by the HTTP-only build; the WebSocket adapter will implement the same
 * interface, so domain services never depend on a socket library.
 *
 * Events are notifications, not state: a dropped or duplicated event must only
 * cost a refetch over HTTP.
 */
export interface EventTransport {
  publish(userId: string, event: SocketEvent<unknown>): void;
}

/** Allows services to be wired before the socket server is listening. */
export class ForwardingEventTransport implements EventTransport {
  target: EventTransport | null = null;

  publish(userId: string, event: SocketEvent<unknown>): void {
    this.target?.publish(userId, event);
  }
}

export class MemoryEventTransport implements EventTransport {
  private readonly log: PublishedEvent[] = [];

  publish(userId: string, event: SocketEvent<unknown>): void {
    this.log.push({ userId, event });
  }

  all(): PublishedEvent[] {
    return [...this.log];
  }

  forUser(userId: string): PublishedEvent[] {
    return this.log.filter((entry) => entry.userId === userId);
  }

  take(): PublishedEvent[] {
    const entries = [...this.log];
    this.log.length = 0;
    return entries;
  }

  clear(): void {
    this.log.length = 0;
  }
}
