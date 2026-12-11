import { z } from 'zod';
import { LIMITS } from './constants.js';

/* ------------------------------------------------------------------ */
/* Primitives                                                          */
/* ------------------------------------------------------------------ */

const finiteNumber = z.number().finite();
const nonNegativeFinite = finiteNumber.min(0);
const integer = z.number().int();
const nonNegativeInt = integer.min(0);

export const blockTypeSchema = z.enum(['I', 'O', 'T', 'L', 'J', 'S', 'Z']);
export const scoreStatusSchema = z.enum(['pending', 'verified', 'rejected']);
export const leaderboardWindowSchema = z.enum(['all_time', '24h']);

export const usernameSchema = z
  .string()
  .min(3)
  .max(24)
  .regex(/^[A-Za-z0-9_]+$/, 'username may only contain letters, digits and underscore');

export const emailSchema = z
  .string()
  .email()
  .max(254)
  .transform((value) => value.trim().toLowerCase());

export const passwordSchema = z.string().min(8).max(128);

/* ------------------------------------------------------------------ */
/* Auth                                                                */
/* ------------------------------------------------------------------ */

export const registerSchema = z
  .object({
    username: usernameSchema,
    email: emailSchema,
    password: passwordSchema,
  })
  .strict();

export const loginSchema = z
  .object({
    email: emailSchema,
    password: z.string().min(1).max(128),
  })
  .strict();

/* ------------------------------------------------------------------ */
/* Sessions / actions                                                  */
/* ------------------------------------------------------------------ */

export const createSessionSchema = z
  .object({
    rulesetId: z.string().min(1).max(64),
  })
  .strict();

export const finishSessionSchema = z
  .object({
    lastActionSeq: nonNegativeInt,
  })
  .strict();

export const actionInputSchema = z
  .object({
    seq: nonNegativeInt,
    tick: nonNegativeInt,
    kind: z.string().min(1).max(32),
    payload: z.unknown(),
  })
  .strict();

export const actionsSchema = z
  .object({
    actions: z.array(actionInputSchema).min(1).max(LIMITS.maxActionBatch),
  })
  .strict();

/* ------------------------------------------------------------------ */
/* Scores                                                              */
/* ------------------------------------------------------------------ */

export const submitScoreSchema = z
  .object({
    sessionId: z.string().min(1).max(64),
    heightM: nonNegativeFinite,
    achievedAtTick: nonNegativeInt,
    lastActionSeq: nonNegativeInt,
  })
  .strict();

/* ------------------------------------------------------------------ */
/* Tower snapshots                                                     */
/* ------------------------------------------------------------------ */

export const chunkBlockSchema = z
  .object({
    id: z.string().min(1).max(64),
    type: blockTypeSchema,
    xWorldPx: finiteNumber,
    yFromChunkBottomWorldPx: finiteNumber,
    rotationDeg: nonNegativeFinite.lt(360),
  })
  .strict();

export const activeChunkSchema = z
  .object({
    chunkIndex: nonNegativeInt,
    startHeightM: nonNegativeFinite,
    endHeightM: nonNegativeFinite,
    blocks: z.array(chunkBlockSchema).max(LIMITS.maxSnapshotBlocks),
  })
  .strict();

export const towerSnapshotSchema = z
  .object({
    rulesetId: z.string().min(1).max(64),
    rulesetVersion: z.string().min(1).max(32),
    currentHeightM: nonNegativeFinite,
    totalBlockCount: nonNegativeInt,
    clientRevision: nonNegativeInt,
    activeChunk: activeChunkSchema.nullable(),
  })
  .strict();

/* ------------------------------------------------------------------ */
/* Query                                                               */
/* ------------------------------------------------------------------ */

const cursorSchema = z.string().min(1).max(512).optional();
const limitSchema = z.coerce
  .number()
  .int()
  .min(1)
  .max(LIMITS.maxPageLimit)
  .optional();

export const scoresQuerySchema = z.object({
  sessionId: z.string().min(1).max(64).optional(),
  cursor: cursorSchema,
  limit: limitSchema,
});

export const leaderboardQuerySchema = z.object({
  window: leaderboardWindowSchema.optional(),
  rulesetId: z.string().min(1).max(64).optional(),
  cursor: cursorSchema,
  limit: limitSchema,
});

export const leaderboardMeQuerySchema = z.object({
  window: leaderboardWindowSchema.optional(),
  rulesetId: z.string().min(1).max(64).optional(),
});

export const sessionParamsSchema = z.object({
  id: z.string().min(1).max(64),
});

export const playerParamsSchema = z.object({
  id: z.string().min(1).max(64),
});

export const scoreParamsSchema = z.object({
  id: z.string().min(1).max(64),
});
