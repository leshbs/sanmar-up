/** Shared limits. Concrete values are pinned here and documented in the contract. */
export const API_VERSION = 1 as const;

export const LIMITS = {
  /** Maximum number of actions accepted in one POST /game/sessions/:id/actions call. */
  maxActionBatch: 50,
  /** Maximum number of blocks stored in one active-chunk snapshot. */
  maxSnapshotBlocks: 200,
  /** Maximum page size for leaderboard / score history endpoints. */
  maxPageLimit: 50,
  /** Default page size when the client does not send `limit`. */
  defaultPageLimit: 20,
  /** Maximum number of active refresh tokens kept per user. */
  maxRefreshTokensPerUser: 10,
  /** Maximum length of a client Idempotency-Key header. */
  maxIdempotencyKeyLength: 200,
  /** Maximum request body size for JSON routes (1 MiB). */
  maxBodyBytes: 1024 * 1024,
} as const;

export const DEFAULT_RULESET_ID = 'standard' as const;

export const REFRESH_COOKIE_NAME = 'sanmar_rt' as const;
/** Identifies the gameplay implementation intended for new online sessions.
 * A version identifier alone is not proof that a client used this engine. */
export const GAME_ENGINE_VERSION = 'd2-matter-0.1.0';
