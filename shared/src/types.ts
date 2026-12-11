/**
 * Cross-network contract types for SANMAR UP! v1.
 * Owned by D4; changes follow the contract-change process in
 * KONTRAK-KERJA-DAN-INTEGRASI.md section 14.
 */

export type BlockType = 'I' | 'O' | 'T' | 'L' | 'J' | 'S' | 'Z';
export type ScoreStatus = 'pending' | 'verified' | 'rejected';
export type SessionStatus = 'active' | 'finished' | 'expired';
export type LeaderboardWindow = 'all_time' | '24h';
export type ChallengeOutcome = 'applied' | 'declined';

export type ApiMeta = {
  requestId: string;
  apiVersion: 1;
};

export type ApiSuccess<T> = {
  data: T;
  meta: ApiMeta;
};

export type ApiFailure = {
  error: {
    code: string;
    message: string;
    details?: unknown;
  };
  meta: ApiMeta;
};

export type Page<T> = {
  items: T[];
  nextCursor: string | null;
};

/* ------------------------------------------------------------------ */
/* Ruleset                                                             */
/* ------------------------------------------------------------------ */

export type ActionKind = 'spawn' | 'move' | 'rotate' | 'drop' | 'settle' | 'rebuild';

export type RulesetConfig = {
  /** Vertical size of one rendering/snapshot chunk, in virtual metres. */
  chunkHeightM: number;
  /** World pixels per virtual metre (fixed for a ruleset). */
  worldPxPerMeter: number;
  /** Physics cell size in world pixels. */
  cellSizeWorldPx: number;
  /** Reject heights above this value. */
  maxHeightM: number;
  /** Reject towers larger than this block count. */
  maxBlocksPerTower: number;
  /** Gravity magnitude in world units; pinned per ruleset. */
  gravity: number;
  /** Action kinds accepted in the server action log for this ruleset. */
  allowedActionKinds: ActionKind[];
  /** Basic score-verification thresholds (see docs/adr/0002). */
  score: {
    /** Minimum accepted height in metres. */
    minHeightM: number;
    /** Maximum plausible height growth per accepted action, used for basic checks. */
    maxHeightMPerAcceptedAction: number;
  };
};

export type Ruleset = {
  rulesetId: string;
  rulesetVersion: string;
  config: RulesetConfig;
};

/* ------------------------------------------------------------------ */
/* Auth / players                                                      */
/* ------------------------------------------------------------------ */

export type RegisterDto = {
  username: string;
  email: string;
  password: string;
};

export type RegisterResultDto = {
  userId: string;
};

export type LoginDto = {
  email: string;
  password: string;
};

export type AuthTokensDto = {
  accessToken: string;
  expiresAt: string;
  userId: string;
};

export type PlayerProfileDto = {
  userId: string;
  username: string;
  avatarUrl: string | null;
  verifiedPersonalBestM: number | null;
};

/* ------------------------------------------------------------------ */
/* Sessions / actions                                                  */
/* ------------------------------------------------------------------ */

export type SessionDto = {
  sessionId: string;
  seed: string;
  engineVersion: string | null;
  rulesetId: string;
  rulesetVersion: string;
  config: RulesetConfig;
  startedAt: string;
};

export type ActiveSessionDto = {
  /** Metadata only: not enough to restore a game or its physics state. */
  session: {
    sessionId: string;
    engineVersion: string | null;
    rulesetId: string;
    rulesetVersion: string;
    startedAt: string;
    acceptedThroughSeq: number;
  } | null;
};

export type FinishSessionDto = {
  sessionId: string;
  status: 'finished';
  finishedAt: string;
};

export type ActionInput = {
  /** Transport fields only; replay validation and deterministic ordering are not implemented. */
  seq: number;
  tick: number;
  kind: string;
  payload: unknown;
};

export type ActionsDto = {
  acceptedThroughSeq: number;
};

/* ------------------------------------------------------------------ */
/* Scores                                                              */
/* ------------------------------------------------------------------ */

export type SubmitScoreDto = {
  sessionId: string;
  heightM: number;
  achievedAtTick: number;
  lastActionSeq: number;
};

export type ScoreDto = {
  id: string;
  sessionId: string;
  heightM: number;
  achievedAt: string;
  status: ScoreStatus;
  verifiedAt: string | null;
  rejectionCode: string | null;
};

/* ------------------------------------------------------------------ */
/* Leaderboard                                                         */
/* ------------------------------------------------------------------ */

export type LeaderboardEntry = {
  rank: number;
  userId: string;
  username: string;
  avatarUrl: string | null;
  scoreHeightM: number;
  scoreAchievedAt: string;
  currentHeightM: number;
  activeChunkIndex: number | null;
};

/* ------------------------------------------------------------------ */
/* Tower snapshots                                                     */
/* ------------------------------------------------------------------ */

export type ChunkBlock = {
  id: string;
  type: BlockType;
  xWorldPx: number;
  yFromChunkBottomWorldPx: number;
  rotationDeg: number;
};

export type ActiveChunk = {
  chunkIndex: number;
  startHeightM: number;
  endHeightM: number;
  blocks: ChunkBlock[];
};

export type TowerSnapshot = {
  /** Display snapshot of the active chunk, not a recovery checkpoint. */
  userId: string;
  sessionId: string;
  rulesetId: string;
  rulesetVersion: string;
  currentHeightM: number;
  totalBlockCount: number;
  revision: number;
  activeChunk: ActiveChunk | null;
  updatedAt: string;
};

export type TowerSnapshotInput = Omit<
  TowerSnapshot,
  'userId' | 'sessionId' | 'revision' | 'updatedAt'
> & {
  clientRevision: number;
};

/* ------------------------------------------------------------------ */
/* Error codes                                                         */
/* ------------------------------------------------------------------ */

export type ApiErrorCode =
  | 'VALIDATION_ERROR'
  | 'UNAUTHENTICATED'
  | 'FORBIDDEN'
  | 'NOT_FOUND'
  | 'CONFLICT'
  | 'EXPIRED'
  | 'RATE_LIMITED'
  | 'INTERNAL_ERROR';

/* ------------------------------------------------------------------ */
/* Realtime notifications (contract shared with D5)                    */
/* ------------------------------------------------------------------ */

export type SocketEvent<T> = {
  eventId: string;
  type: string;
  apiVersion: 1;
  occurredAt: string;
  data: T;
};

/**
 * Browser -> server handshake message. The ticket is obtained over HTTP with a
 * bearer token and must never be placed in the WebSocket URL.
 */
export type SocketAuthMessage = {
  type: 'auth';
  ticket: string;
};

export type LeaderboardUpdateEvent = {
  window: LeaderboardWindow;
  rulesetId: string;
};

export type TowerChunkUpdateEvent = {
  userId: string;
  revision: number;
};
