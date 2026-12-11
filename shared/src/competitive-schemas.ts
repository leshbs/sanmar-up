import { z } from 'zod';
import { LIMITS } from './constants.js';
import { CHALLENGE_STATUSES, QUIZ_CATEGORIES, QUIZ_DIFFICULTIES } from './competitive.js';

/**
 * Request schemas for the competitive endpoints. Response types live in
 * `competitive.ts`; only endpoints implemented today get a schema, so the
 * contract cannot advertise power-up/event/reward routes that do not exist yet.
 */

/* ------------------------------------------------------------------ */
/* Quiz                                                                */
/* ------------------------------------------------------------------ */

export const quizCategorySchema = z.enum(QUIZ_CATEGORIES);

export const quizDifficultySchema = z.enum(QUIZ_DIFFICULTIES);

export const quizOptionIndexSchema = z.union([
  z.literal(0),
  z.literal(1),
  z.literal(2),
  z.literal(3),
]);

export const startQuizAttemptSchema = z
  .object({
    category: quizCategorySchema.optional(),
  })
  .strict();

export const answerQuizAttemptSchema = z
  .object({
    optionIndex: quizOptionIndexSchema,
  })
  .strict();

export const quizAttemptParamsSchema = z.object({
  id: z.string().min(1).max(64),
});

/* ------------------------------------------------------------------ */
/* Challenges                                                          */
/* ------------------------------------------------------------------ */

export const createChallengeSchema = z
  .object({
    token: z.string().min(1).max(200),
    targetUserId: z.string().min(1).max(64),
  })
  .strict();

export const ackChallengeSchema = z
  .object({
    outcome: z.enum(['applied', 'declined']),
  })
  .strict();

export const challengeParamsSchema = z.object({
  id: z.string().min(1).max(64),
});

export const challengeStatusSchema = z.enum(CHALLENGE_STATUSES);

const cursorSchema = z.string().min(1).max(512).optional();

const limitSchema = z.coerce
  .number()
  .int()
  .min(1)
  .max(LIMITS.maxPageLimit)
  .optional();

/* ------------------------------------------------------------------ */
/* Power-ups                                                           */
/* ------------------------------------------------------------------ */

export const powerUpParamsSchema = z.object({
  id: z.string().min(1).max(64),
});

/* ------------------------------------------------------------------ */
/* Events and rewards                                                  */
/* ------------------------------------------------------------------ */

export const eventParamsSchema = z.object({
  id: z.string().min(1).max(64),
});

export const rewardParamsSchema = z.object({
  id: z.string().min(1).max(128),
});

export const challengeInboxQuerySchema = z.object({
  status: challengeStatusSchema.optional(),
  cursor: cursorSchema,
  limit: limitSchema,
});
