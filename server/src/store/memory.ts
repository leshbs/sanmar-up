import type { ScoreStatus } from '@sanmar/shared';
import { apiErrors } from '../errors.js';
import { newId } from '../ids.js';
import type {
  ActionRecord,
  GameSessionRecord,
  IdempotencyRecord,
  LeaderboardCandidate,
  NewScore,
  NewSnapshot,
  NewUser,
  RefreshTokenRecord,
  ScoreRecord,
  Store,
  TowerSnapshotRecord,
  UserRecord,
} from './types.js';

function sameJson(a: unknown, b: unknown): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

/**
 * Zero-setup store used by local development, demos and the automated tests.
 * It is intentionally in-process; data is lost on restart. Production uses the
 * Prisma adapter against PostgreSQL.
 */
export class MemoryStore implements Store {
  private readonly users = new Map<string, UserRecord>();
  private readonly emailToUserId = new Map<string, string>();
  private readonly refreshTokens = new Map<string, RefreshTokenRecord>();
  private readonly sessions = new Map<string, GameSessionRecord>();
  private readonly activeSessionByUser = new Map<string, string>();
  private readonly actions = new Map<string, ActionRecord[]>();
  private readonly scores = new Map<string, ScoreRecord>();
  private readonly scoreIdsByUser = new Map<string, string[]>();
  private readonly snapshots = new Map<string, TowerSnapshotRecord>();
  private readonly idempotency = new Map<string, IdempotencyRecord>();

  async createUser(user: NewUser): Promise<UserRecord> {
    if (this.emailToUserId.has(user.email)) {
      throw apiErrors.conflict('An account with this email already exists');
    }
    for (const existing of this.users.values()) {
      if (existing.username.toLowerCase() === user.username.toLowerCase()) {
        throw apiErrors.conflict('This username is already taken');
      }
    }
    const record: UserRecord = { ...user, createdAt: new Date() };
    this.users.set(record.id, record);
    this.emailToUserId.set(record.email, record.id);
    return record;
  }

  async findUserByEmail(email: string): Promise<UserRecord | null> {
    const id = this.emailToUserId.get(email);
    return id ? this.users.get(id) ?? null : null;
  }

  async findUserById(id: string): Promise<UserRecord | null> {
    return this.users.get(id) ?? null;
  }

  async setVerifiedPersonalBest(userId: string, heightM: number): Promise<void> {
    const user = this.users.get(userId);
    if (!user) return;
    if (user.verifiedPersonalBestM === null || heightM > user.verifiedPersonalBestM) {
      user.verifiedPersonalBestM = heightM;
    }
  }

  async createRefreshToken(token: RefreshTokenRecord): Promise<void> {
    this.refreshTokens.set(token.id, token);
  }

  async findRefreshTokenByHash(tokenHash: string): Promise<RefreshTokenRecord | null> {
    for (const token of this.refreshTokens.values()) {
      if (token.tokenHash === tokenHash) return token;
    }
    return null;
  }

  async revokeRefreshToken(id: string, at: Date): Promise<void> {
    const token = this.refreshTokens.get(id);
    if (token && token.revokedAt === null) token.revokedAt = at;
  }

  async revokeRefreshTokensForUser(userId: string, at: Date): Promise<void> {
    for (const token of this.refreshTokens.values()) {
      if (token.userId === userId && token.revokedAt === null) token.revokedAt = at;
    }
  }

  async pruneRefreshTokens(userId: string, keep: number, now: Date): Promise<void> {
    const active = [...this.refreshTokens.values()]
      .filter((token) => token.userId === userId && token.revokedAt === null && token.expiresAt > now)
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
    for (const stale of active.slice(keep)) {
      this.refreshTokens.delete(stale.id);
    }
  }

  async createSession(session: GameSessionRecord): Promise<GameSessionRecord> {
    const activeId = this.activeSessionByUser.get(session.userId);
    if (activeId && this.sessions.get(activeId)?.status === 'active') {
      throw apiErrors.conflict('An online session is already active for this player', {
        sessionId: activeId,
      });
    }
    if (this.sessions.has(session.id)) {
      throw apiErrors.conflict('Session id already exists');
    }
    this.sessions.set(session.id, session);
    this.activeSessionByUser.set(session.userId, session.id);
    this.actions.set(session.id, []);
    return session;
  }

  async findSessionById(id: string): Promise<GameSessionRecord | null> {
    return this.sessions.get(id) ?? null;
  }

  async findActiveSessionByUser(userId: string): Promise<GameSessionRecord | null> {
    const id = this.activeSessionByUser.get(userId);
    if (!id) return null;
    const session = this.sessions.get(id);
    return session && session.status === 'active' ? session : null;
  }

  async finishSession(
    id: string,
    finishedAt: Date,
    lastActionSeq: number,
  ): Promise<GameSessionRecord> {
    const session = this.sessions.get(id);
    if (!session) throw apiErrors.notFound('Session not found');
    if (session.status === 'finished') return session;
    if (session.status === 'expired') throw apiErrors.conflict('Session has expired');
    if (lastActionSeq > session.acceptedThroughSeq) {
      throw apiErrors.conflict('lastActionSeq is ahead of the accepted action log', {
        acceptedThroughSeq: session.acceptedThroughSeq,
      });
    }
    session.status = 'finished';
    session.finishedAt = finishedAt;
    this.activeSessionByUser.delete(session.userId);
    return session;
  }

  async appendActions(sessionId: string, batch: ActionRecord[]): Promise<number> {
    const session = this.sessions.get(sessionId);
    if (!session) throw apiErrors.notFound('Session not found');
    if (session.status !== 'active') throw apiErrors.conflict('Session is not active');

    // Validate the whole batch before replacing the stored log. A later
    // conflict must not leave earlier actions from the batch behind.
    const existing = [...(this.actions.get(sessionId) ?? [])];
    const bySeq = new Map(existing.map((action) => [action.seq, action]));
    let expected = session.acceptedThroughSeq + 1;
    let lastTick = existing.find((action) => action.seq === session.acceptedThroughSeq)?.tick ?? 0;

    for (const action of batch) {
      const previous = bySeq.get(action.seq);
      if (previous) {
        if (
          previous.kind !== action.kind ||
          previous.tick !== action.tick ||
          !sameJson(previous.payload, action.payload)
        ) {
          throw apiErrors.conflict('Conflicting payload for an already accepted action seq', {
            seq: action.seq,
          });
        }
        continue;
      }
      if (action.seq !== expected) {
        throw apiErrors.conflict('Actions must be sequential and contiguous', {
          expected,
          received: action.seq,
        });
      }
      if (action.tick < lastTick) {
        throw apiErrors.conflict('Action tick must not go backwards', { previousTick: lastTick, received: action.tick });
      }
      existing.push(action);
      bySeq.set(action.seq, action);
      expected += 1;
      lastTick = action.tick;
    }

    this.actions.set(sessionId, existing);
    session.acceptedThroughSeq = expected - 1;
    return session.acceptedThroughSeq;
  }

  async createScore(score: NewScore): Promise<ScoreRecord> {
    const record: ScoreRecord = { ...score, createdAt: new Date() };
    this.scores.set(record.id, record);
    const ids = this.scoreIdsByUser.get(record.userId) ?? [];
    ids.push(record.id);
    this.scoreIdsByUser.set(record.userId, ids);
    return record;
  }

  async findScoreById(id: string): Promise<ScoreRecord | null> {
    return this.scores.get(id) ?? null;
  }

  async updateScore(
    id: string,
    patch: { status: ScoreStatus; verifiedAt: Date | null; rejectionCode: string | null },
  ): Promise<ScoreRecord> {
    const score = this.scores.get(id);
    if (!score) throw apiErrors.notFound('Score not found');
    score.status = patch.status;
    score.verifiedAt = patch.verifiedAt;
    score.rejectionCode = patch.rejectionCode;
    return score;
  }

  async listScoresByUser(userId: string, sessionId?: string): Promise<ScoreRecord[]> {
    const ids = this.scoreIdsByUser.get(userId) ?? [];
    return ids
      .map((id) => this.scores.get(id))
      .filter((score): score is ScoreRecord => score !== undefined)
      .filter((score) => (sessionId ? score.sessionId === sessionId : true))
      .sort(
        (a, b) =>
          b.achievedAt.getTime() - a.achievedAt.getTime() ||
          b.createdAt.getTime() - a.createdAt.getTime() ||
          a.id.localeCompare(b.id),
      );
  }

  async listVerifiedScoresForUser(
    userId: string,
    rulesetId: string,
    since: Date | null,
  ): Promise<ScoreRecord[]> {
    return (await this.listScoresByUser(userId)).filter(
      (score) =>
        score.status === 'verified' &&
        score.rulesetId === rulesetId &&
        (since === null || score.achievedAt.getTime() > since.getTime()),
    );
  }

  async listAllVerifiedScores(
    rulesetId: string,
    since: Date | null,
  ): Promise<LeaderboardCandidate[]> {
    const result: LeaderboardCandidate[] = [];
    for (const score of this.scores.values()) {
      if (score.status !== 'verified' || score.rulesetId !== rulesetId) continue;
      if (since !== null && score.achievedAt.getTime() <= since.getTime()) continue;
      const user = this.users.get(score.userId);
      if (!user) continue;
      result.push({ ...score, username: user.username, avatarUrl: user.avatarUrl });
    }
    return result;
  }

  async getSnapshotByUserId(userId: string): Promise<TowerSnapshotRecord | null> {
    return this.snapshots.get(userId) ?? null;
  }

  async saveSnapshot(snapshot: NewSnapshot): Promise<TowerSnapshotRecord> {
    const current = this.snapshots.get(snapshot.userId);
    if (current) {
      if (snapshot.clientRevision <= current.clientRevision) {
        throw apiErrors.conflict('Stale clientRevision', {
          clientRevision: current.clientRevision,
        });
      }
    }
    const record: TowerSnapshotRecord = {
      ...snapshot,
      revision: (current?.revision ?? 0) + 1,
      updatedAt: new Date(),
    };
    this.snapshots.set(snapshot.userId, record);

    // A snapshot only makes sense for the session that produced it.
    const session = this.sessions.get(snapshot.sessionId);
    if (session) this.activeSessionByUser.set(session.userId, session.id);
    return record;
  }

  async getIdempotency(
    scopeKey: string,
    now: Date,
    ttlMs: number,
  ): Promise<IdempotencyRecord | null> {
    const record = this.idempotency.get(scopeKey);
    if (!record) return null;
    if (now.getTime() - record.createdAt.getTime() > ttlMs) {
      this.idempotency.delete(scopeKey);
      return null;
    }
    return record;
  }

  async saveIdempotency(record: IdempotencyRecord): Promise<void> {
    this.idempotency.set(record.scopeKey, record);
  }

  /** Test helper: create a user without going through auth. */
  async createTestUser(username: string, email: string): Promise<UserRecord> {
    return this.createUser({
      id: newId('usr'),
      username,
      email,
      passwordHash: 'not-used',
      avatarUrl: null,
      verifiedPersonalBestM: null,
    });
  }
}
