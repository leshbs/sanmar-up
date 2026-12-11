/**
 * Single-use WebSocket tickets. A client mints one over HTTP with a bearer token
 * and then sends it as the first message on the socket; the ticket is never put
 * in the WebSocket URL, so it cannot leak through proxy or server logs.
 *
 * Tickets are ephemeral and short lived, so they live in memory even when
 * STORE=prisma: they are a handshake detail, not domain data.
 */
export type SocketTicketRecord = {
  id: string;
  userId: string;
  createdAt: Date;
  expiresAt: Date;
  usedAt: Date | null;
};

export interface SocketTicketStore {
  createTicket(ticket: SocketTicketRecord): Promise<SocketTicketRecord>;
  /**
   * Spends a ticket atomically. Resolves to the record the first time, and to
   * null when it is unknown, expired or already spent.
   */
  consumeTicket(id: string, at: Date): Promise<SocketTicketRecord | null>;
  /** Drops expired tickets so the map cannot grow forever. */
  deleteExpiredTickets(now: Date): Promise<number>;
}

export class MemorySocketTicketStore implements SocketTicketStore {
  private readonly tickets = new Map<string, SocketTicketRecord>();

  async createTicket(ticket: SocketTicketRecord): Promise<SocketTicketRecord> {
    this.tickets.set(ticket.id, { ...ticket });
    await this.deleteExpiredTickets(ticket.createdAt);
    return { ...ticket };
  }

  async consumeTicket(id: string, at: Date): Promise<SocketTicketRecord | null> {
    const ticket = this.tickets.get(id);
    if (!ticket) return null;
    if (ticket.usedAt !== null || ticket.expiresAt.getTime() <= at.getTime()) {
      this.tickets.delete(id);
      return null;
    }
    // No await between the read and the write: a second handshake cannot win.
    ticket.usedAt = at;
    this.tickets.delete(id);
    return { ...ticket };
  }

  async deleteExpiredTickets(now: Date): Promise<number> {
    let removed = 0;
    for (const [id, ticket] of this.tickets) {
      if (ticket.expiresAt.getTime() <= now.getTime()) {
        this.tickets.delete(id);
        removed += 1;
      }
    }
    return removed;
  }
}
