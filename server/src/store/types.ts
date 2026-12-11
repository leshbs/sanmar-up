import type {
  ActiveChunk,
  ChunkBlock,
  RulesetConfig,
  ScoreStatus,
  SessionStatus,
} from '@sanmar/shared';

export type UserRecord = {
  id: string;
  username: string;
  email: string;
  passwordHash: string;
  avatarUrl: string | null;
  verifiedPersonalBestM: number | null;
  createdAt: Date;
};

export type RefreshTokenRecord = {
  id: string;
  userId: string;
  tokenHash: string;
  expiresAt: Date;
  revokedAt: Date | null;
  createdAt: Date;
};

export type GameSessionRecord = {
  id: string;
  userId: string;
  engineVersion: string | null;
  rulesetId: string;
  rulesetVersion: string;
  seed: string;
  status: SessionStatus;
  startedAt: Date;
  finishedAt: Date | null;
  acceptedThroughSeq: number;
  config: RulesetConfig;
};

export type ActionRecord = {
  sessionId: string;
  seq: number;
  tick: number;
  kind: string;
  payload: unknown;
  createdAt: Date;
};

export type ScoreRecord = {
  id: string;
  userId: string;
  sessionId: string;
  rulesetId: string;
  heightM: number;
  achievedAt: Date;
  achievedAtTick: number;
  lastActionSeq: number;
  status: ScoreStatus;
  verifiedAt: Date | null;
  rejectionCode: string | null;
  createdAt: Date;
};

export type TowerSnapshotRecord = {
  userId: string;
  sessionId: string;
  rulesetId: string;
  rulesetVersion: string;
  currentHeightM: number;
  totalBlockCount: number;
  revision: number;
  clientRevision: number;
  activeChunk: ActiveChunk | null;
  updatedAt: Date;
};

export type IdempotencyRecord = {
  scopeKey: string;
  requestHash: string;
  statusCode: number;
  responseData: unknown;
  createdAt: Date;
};

export type LeaderboardCandidate = ScoreRecord & {
  username: string;
  avatarUrl: string | null;
};

export type NewUser = Omit<UserRecord, 'createdAt'>;
export type NewScore = Omit<ScoreRecord, 'createdAt'>;
export type NewSnapshot = Omit<TowerSnapshotRecord, 'updatedAt' | 'revision'>;

/**
 * Persistence port. The memory implementation is the zero-setup default; the
 * Prisma implementation is the production adapter. Services only depend on this
 * interface, so neither knows which one is active.
 */
export interface Store {
  /* users */
  createUser(user: NewUser): Promise<UserRecord>;
  findUserByEmail(email: string): Promise<UserRecord | null>;
  findUserById(id: string): Promise<UserRecord | null>;
  setVerifiedPersonalBest(userId: string, heightM: number): Promise<void>;

  /* refresh tokens */
  createRefreshToken(token: RefreshTokenRecord): Promise<void>;
  findRefreshTokenByHash(tokenHash: string): Promise<RefreshTokenRecord | null>;
  revokeRefreshToken(id: string, at: Date): Promise<void>;
  revokeRefreshTokensForUser(userId: string, at: Date): Promise<void>;
  pruneRefreshTokens(userId: string, keep: number, now: Date): Promise<void>;

  /* sessions + action log */
  createSession(session: GameSessionRecord): Promise<GameSessionRecord>;
  findSessionById(id: string): Promise<GameSessionRecord | null>;
  findActiveSessionByUser(userId: string): Promise<GameSessionRecord | null>;
  finishSession(
    id: string,
    finishedAt: Date,
    lastActionSeq: number,
  ): Promise<GameSessionRecord>;
  appendActions(sessionId: string, actions: ActionRecord[]): Promise<number>;

  /* scores */
  createScore(score: NewScore): Promise<ScoreRecord>;
  findScoreById(id: string): Promise<ScoreRecord | null>;
  updateScore(
    id: string,
    patch: {
      status: ScoreStatus;
      verifiedAt: Date | null;
      rejectionCode: string | null;
    },
  ): Promise<ScoreRecord>;
  listScoresByUser(userId: string, sessionId?: string): Promise<ScoreRecord[]>;
  listVerifiedScoresForUser(
    userId: string,
    rulesetId: string,
    since: Date | null,
  ): Promise<ScoreRecord[]>;
  listAllVerifiedScores(
    rulesetId: string,
    since: Date | null,
  ): Promise<LeaderboardCandidate[]>;

  /* tower snapshots */
  getSnapshotByUserId(userId: string): Promise<TowerSnapshotRecord | null>;
  saveSnapshot(snapshot: NewSnapshot): Promise<TowerSnapshotRecord>;

  /* idempotency */
  getIdempotency(scopeKey: string, now: Date, ttlMs: number): Promise<IdempotencyRecord | null>;
  saveIdempotency(record: IdempotencyRecord): Promise<void>;
}

export type { ChunkBlock };
