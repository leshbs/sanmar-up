import { Prisma, PrismaClient } from '@prisma/client';
import type { ActiveChunk, RulesetConfig, ScoreStatus, SessionStatus } from '@sanmar/shared';
import type { AppConfig } from '../config.js';
import { ApiError, apiErrors } from '../errors.js';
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

type UserRow = Prisma.UserGetPayload<Record<string, never>>;
type RefreshTokenRow = Prisma.RefreshTokenGetPayload<Record<string, never>>;
type SessionRow = Prisma.GameSessionGetPayload<Record<string, never>>;
type ScoreRow = Prisma.ScoreRecordGetPayload<Record<string, never>>;
type SnapshotRow = Prisma.TowerSnapshotGetPayload<Record<string, never>>;
type IdempotencyRow = Prisma.IdempotencyKeyGetPayload<Record<string, never>>;
type CandidateRow = Prisma.ScoreRecordGetPayload<{
  include: { user: { select: { username: true; avatarUrl: true } } };
}>;

function mapUser(row: UserRow): UserRecord {
  return {
    id: row.id,
    username: row.username,
    email: row.email,
    passwordHash: row.passwordHash,
    avatarUrl: row.avatarUrl,
    verifiedPersonalBestM: row.verifiedPersonalBestM,
    createdAt: row.createdAt,
  };
}

function mapRefreshToken(row: RefreshTokenRow): RefreshTokenRecord {
  return {
    id: row.id,
    userId: row.userId,
    tokenHash: row.tokenHash,
    expiresAt: row.expiresAt,
    revokedAt: row.revokedAt,
    createdAt: row.createdAt,
  };
}

function mapSession(row: SessionRow): GameSessionRecord {
  return {
    id: row.id,
    userId: row.userId,
    engineVersion: row.engineVersion,
    rulesetId: row.rulesetId,
    rulesetVersion: row.rulesetVersion,
    seed: row.seed,
    status: row.status as SessionStatus,
    startedAt: row.startedAt,
    finishedAt: row.finishedAt,
    acceptedThroughSeq: row.acceptedThroughSeq,
    config: row.config as unknown as RulesetConfig,
  };
}

function mapScore(row: ScoreRow): ScoreRecord {
  return {
    id: row.id,
    userId: row.userId,
    sessionId: row.sessionId,
    rulesetId: row.rulesetId,
    heightM: row.heightM,
    achievedAt: row.achievedAt,
    achievedAtTick: row.achievedAtTick,
    lastActionSeq: row.lastActionSeq,
    status: row.status as ScoreStatus,
    verifiedAt: row.verifiedAt,
    rejectionCode: row.rejectionCode,
    createdAt: row.createdAt,
  };
}

function mapCandidate(row: CandidateRow): LeaderboardCandidate {
  return { ...mapScore(row), username: row.user.username, avatarUrl: row.user.avatarUrl };
}

function mapSnapshot(row: SnapshotRow): TowerSnapshotRecord {
  return {
    userId: row.userId,
    sessionId: row.sessionId,
    rulesetId: row.rulesetId,
    rulesetVersion: row.rulesetVersion,
    currentHeightM: row.currentHeightM,
    totalBlockCount: row.totalBlockCount,
    revision: row.revision,
    clientRevision: row.clientRevision,
    activeChunk: (row.activeChunk ?? null) as unknown as ActiveChunk | null,
    updatedAt: row.updatedAt,
  };
}

function mapIdempotency(row: IdempotencyRow): IdempotencyRecord {
  return {
    scopeKey: row.scopeKey,
    requestHash: row.requestHash,
    statusCode: row.statusCode,
    responseData: row.responseData,
    createdAt: row.createdAt,
  };
}

function isUniqueViolation(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    (error.code === 'P2002' || error.code === 'P2034')
  );
}

function json(value: unknown): Prisma.InputJsonValue {
  return (value === undefined ? null : value) as Prisma.InputJsonValue;
}

function nullableJson(value: unknown): Prisma.InputJsonValue | typeof Prisma.JsonNull {
  return value === null || value === undefined ? Prisma.JsonNull : (value as Prisma.InputJsonValue);
}

/**
 * PostgreSQL adapter. Implements exactly the same `Store` port as MemoryStore so
 * services are unchanged. Uses serializable transactions for the session and
 * snapshot invariants that must not race.
 */
export class PrismaStore implements Store {
  private constructor(private readonly prisma: PrismaClient) {}

  static async connect(config: AppConfig): Promise<PrismaStore> {
    if (!config.databaseUrl) {
      throw new Error('DATABASE_URL is required when STORE=prisma');
    }
    const prisma = new PrismaClient({
      datasources: { db: { url: config.databaseUrl } },
      log: config.nodeEnv === 'development' ? ['warn', 'error'] : [],
    });
    await prisma.$connect();
    return new PrismaStore(prisma);
  }

  async disconnect(): Promise<void> {
    await this.prisma.$disconnect();
  }

  async createUser(user: NewUser): Promise<UserRecord> {
    try {
      const row = await this.prisma.user.create({
        data: {
          id: user.id,
          username: user.username,
          email: user.email,
          passwordHash: user.passwordHash,
          avatarUrl: user.avatarUrl,
          verifiedPersonalBestM: user.verifiedPersonalBestM,
        },
      });
      return mapUser(row);
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw apiErrors.conflict('An account with this email or username already exists');
      }
      throw error;
    }
  }

  async findUserByEmail(email: string): Promise<UserRecord | null> {
    const row = await this.prisma.user.findUnique({ where: { email } });
    return row ? mapUser(row) : null;
  }

  async findUserById(id: string): Promise<UserRecord | null> {
    const row = await this.prisma.user.findUnique({ where: { id } });
    return row ? mapUser(row) : null;
  }

  async setVerifiedPersonalBest(userId: string, heightM: number): Promise<void> {
    await this.prisma.user.updateMany({
      where: {
        id: userId,
        OR: [{ verifiedPersonalBestM: null }, { verifiedPersonalBestM: { lt: heightM } }],
      },
      data: { verifiedPersonalBestM: heightM },
    });
  }

  async createRefreshToken(token: RefreshTokenRecord): Promise<void> {
    await this.prisma.refreshToken.create({
      data: {
        id: token.id,
        userId: token.userId,
        tokenHash: token.tokenHash,
        expiresAt: token.expiresAt,
        revokedAt: token.revokedAt,
        createdAt: token.createdAt,
      },
    });
  }

  async findRefreshTokenByHash(tokenHash: string): Promise<RefreshTokenRecord | null> {
    const row = await this.prisma.refreshToken.findUnique({ where: { tokenHash } });
    return row ? mapRefreshToken(row) : null;
  }

  async revokeRefreshToken(id: string, at: Date): Promise<void> {
    await this.prisma.refreshToken.updateMany({
      where: { id, revokedAt: null },
      data: { revokedAt: at },
    });
  }

  async revokeRefreshTokensForUser(userId: string, at: Date): Promise<void> {
    await this.prisma.refreshToken.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: at },
    });
  }

  async pruneRefreshTokens(userId: string, keep: number, now: Date): Promise<void> {
    const stale = await this.prisma.refreshToken.findMany({
      where: { userId, revokedAt: null, expiresAt: { gt: now } },
      orderBy: { createdAt: 'desc' },
      skip: keep,
      select: { id: true },
    });
    if (stale.length > 0) {
      await this.prisma.refreshToken.deleteMany({ where: { id: { in: stale.map((t) => t.id) } } });
    }
  }

  async createSession(session: GameSessionRecord): Promise<GameSessionRecord> {
    try {
      return await this.prisma.$transaction(
        async (tx) => {
          const active = await tx.gameSession.findFirst({
            where: { userId: session.userId, status: 'active' },
            select: { id: true },
          });
          if (active) {
            throw apiErrors.conflict('An online session is already active for this player', {
              sessionId: active.id,
            });
          }
          const row = await tx.gameSession.create({
            data: {
              id: session.id,
              userId: session.userId,
              engineVersion: session.engineVersion,
              rulesetId: session.rulesetId,
              rulesetVersion: session.rulesetVersion,
              seed: session.seed,
              status: session.status,
              startedAt: session.startedAt,
              finishedAt: session.finishedAt,
              acceptedThroughSeq: session.acceptedThroughSeq,
              config: json(session.config),
            },
          });
          return mapSession(row);
        },
        { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
      );
    } catch (error) {
      if (error instanceof ApiError) throw error;
      if (isUniqueViolation(error)) {
        throw apiErrors.conflict('An online session is already active for this player');
      }
      throw error;
    }
  }

  async findSessionById(id: string): Promise<GameSessionRecord | null> {
    const row = await this.prisma.gameSession.findUnique({ where: { id } });
    return row ? mapSession(row) : null;
  }

  async findActiveSessionByUser(userId: string): Promise<GameSessionRecord | null> {
    const row = await this.prisma.gameSession.findFirst({
      where: { userId, status: 'active' },
      orderBy: { startedAt: 'desc' },
    });
    return row ? mapSession(row) : null;
  }

  async finishSession(
    id: string,
    finishedAt: Date,
    lastActionSeq: number,
  ): Promise<GameSessionRecord> {
    return this.prisma.$transaction(
      async (tx) => {
        const row = await tx.gameSession.findUnique({ where: { id } });
        if (!row) throw apiErrors.notFound('Session not found');
        if (row.status === 'finished') return mapSession(row);
        if (row.status === 'expired') throw apiErrors.conflict('Session has expired');
        if (lastActionSeq > row.acceptedThroughSeq) {
          throw apiErrors.conflict('lastActionSeq is ahead of the accepted action log', {
            acceptedThroughSeq: row.acceptedThroughSeq,
          });
        }
        const updated = await tx.gameSession.update({
          where: { id },
          data: { status: 'finished', finishedAt },
        });
        return mapSession(updated);
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );
  }

  async appendActions(sessionId: string, batch: ActionRecord[]): Promise<number> {
    return this.prisma.$transaction(
      async (tx) => {
        const session = await tx.gameSession.findUnique({ where: { id: sessionId } });
        if (!session) throw apiErrors.notFound('Session not found');
        if (session.status !== 'active') throw apiErrors.conflict('Session is not active');

        const existing = await tx.sessionAction.findMany({
          where: { sessionId, seq: { in: batch.map((action) => action.seq) } },
        });
        const bySeq = new Map(existing.map((action) => [action.seq, action]));
        let expected = session.acceptedThroughSeq + 1;
        const lastAction = session.acceptedThroughSeq === 0 ? null : await tx.sessionAction.findUnique({
          where: { sessionId_seq: { sessionId, seq: session.acceptedThroughSeq } },
        });
        if (session.acceptedThroughSeq > 0 && !lastAction) {
          throw apiErrors.conflict('Session action log is incomplete');
        }
        let lastTick = lastAction?.tick ?? 0;
        const toCreate: Prisma.SessionActionCreateManyInput[] = [];

        for (const action of batch) {
          const previous = bySeq.get(action.seq);
          if (previous) {
            if (
              previous.kind !== action.kind ||
              previous.tick !== action.tick ||
              JSON.stringify(previous.payload) !== JSON.stringify(action.payload)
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
          toCreate.push({
            sessionId,
            seq: action.seq,
            tick: action.tick,
            kind: action.kind,
            payload: json(action.payload),
            createdAt: action.createdAt,
          });
          expected += 1;
          lastTick = action.tick;
        }

        if (toCreate.length > 0) {
          await tx.sessionAction.createMany({ data: toCreate });
          await tx.gameSession.update({
            where: { id: sessionId },
            data: { acceptedThroughSeq: expected - 1 },
          });
        }
        return expected - 1;
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );
  }

  async createScore(score: NewScore): Promise<ScoreRecord> {
    const row = await this.prisma.scoreRecord.create({
      data: {
        id: score.id,
        userId: score.userId,
        sessionId: score.sessionId,
        rulesetId: score.rulesetId,
        heightM: score.heightM,
        achievedAt: score.achievedAt,
        achievedAtTick: score.achievedAtTick,
        lastActionSeq: score.lastActionSeq,
        status: score.status,
        verifiedAt: score.verifiedAt,
        rejectionCode: score.rejectionCode,
      },
    });
    return mapScore(row);
  }

  async findScoreById(id: string): Promise<ScoreRecord | null> {
    const row = await this.prisma.scoreRecord.findUnique({ where: { id } });
    return row ? mapScore(row) : null;
  }

  async updateScore(
    id: string,
    patch: { status: ScoreStatus; verifiedAt: Date | null; rejectionCode: string | null },
  ): Promise<ScoreRecord> {
    const row = await this.prisma.scoreRecord.update({
      where: { id },
      data: {
        status: patch.status,
        verifiedAt: patch.verifiedAt,
        rejectionCode: patch.rejectionCode,
      },
    });
    return mapScore(row);
  }

  async listScoresByUser(userId: string, sessionId?: string): Promise<ScoreRecord[]> {
    const rows = await this.prisma.scoreRecord.findMany({
      where: { userId, ...(sessionId ? { sessionId } : {}) },
      orderBy: [{ achievedAt: 'desc' }, { createdAt: 'desc' }, { id: 'asc' }],
    });
    return rows.map(mapScore);
  }

  async listVerifiedScoresForUser(
    userId: string,
    rulesetId: string,
    since: Date | null,
  ): Promise<ScoreRecord[]> {
    const rows = await this.prisma.scoreRecord.findMany({
      where: {
        userId,
        rulesetId,
        status: 'verified',
        ...(since ? { achievedAt: { gt: since } } : {}),
      },
      orderBy: [{ achievedAt: 'desc' }, { id: 'asc' }],
    });
    return rows.map(mapScore);
  }

  async listAllVerifiedScores(
    rulesetId: string,
    since: Date | null,
  ): Promise<LeaderboardCandidate[]> {
    const rows = await this.prisma.scoreRecord.findMany({
      where: {
        rulesetId,
        status: 'verified',
        ...(since ? { achievedAt: { gt: since } } : {}),
      },
      include: { user: { select: { username: true, avatarUrl: true } } },
      orderBy: [{ heightM: 'desc' }, { achievedAt: 'asc' }, { userId: 'asc' }],
    });
    return rows.map(mapCandidate);
  }

  async getSnapshotByUserId(userId: string): Promise<TowerSnapshotRecord | null> {
    const row = await this.prisma.towerSnapshot.findUnique({ where: { userId } });
    return row ? mapSnapshot(row) : null;
  }

  async saveSnapshot(snapshot: NewSnapshot): Promise<TowerSnapshotRecord> {
    return this.prisma.$transaction(
      async (tx) => {
        const current = await tx.towerSnapshot.findUnique({ where: { userId: snapshot.userId } });
        if (current && snapshot.clientRevision <= current.clientRevision) {
          throw apiErrors.conflict('Stale clientRevision', {
            clientRevision: current.clientRevision,
          });
        }
        const revision = (current?.revision ?? 0) + 1;
        const data = {
          sessionId: snapshot.sessionId,
          rulesetId: snapshot.rulesetId,
          rulesetVersion: snapshot.rulesetVersion,
          currentHeightM: snapshot.currentHeightM,
          totalBlockCount: snapshot.totalBlockCount,
          revision,
          clientRevision: snapshot.clientRevision,
          activeChunk: nullableJson(snapshot.activeChunk),
        };
        const row = await tx.towerSnapshot.upsert({
          where: { userId: snapshot.userId },
          create: { userId: snapshot.userId, ...data },
          update: data,
        });
        return mapSnapshot(row);
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );
  }

  async getIdempotency(
    scopeKey: string,
    now: Date,
    ttlMs: number,
  ): Promise<IdempotencyRecord | null> {
    const row = await this.prisma.idempotencyKey.findUnique({ where: { scopeKey } });
    if (!row) return null;
    if (now.getTime() - row.createdAt.getTime() > ttlMs) {
      await this.prisma.idempotencyKey.deleteMany({ where: { scopeKey } });
      return null;
    }
    return mapIdempotency(row);
  }

  async saveIdempotency(record: IdempotencyRecord): Promise<void> {
    try {
      await this.prisma.idempotencyKey.create({
        data: {
          scopeKey: record.scopeKey,
          requestHash: record.requestHash,
          statusCode: record.statusCode,
          responseData: json(record.responseData),
          createdAt: record.createdAt,
        },
      });
    } catch (error) {
      // A concurrent retry may have won the insert; the first result is authoritative.
      if (!isUniqueViolation(error)) throw error;
    }
  }
}
