/**
 * Competitive-domain contract (D5): quiz, challenge effects, power-ups,
 * events, rewards and the realtime event payload map.
 *
 * These types extend the v1 network contract in `types.ts`. Adding a type or
 * endpoint is reviewed by the consumers (D2 effects, D3 UI, D4 identity/session/
 * leaderboard); changing the meaning of an existing field still follows the
 * contract-change process in KONTRAK-KERJA-DAN-INTEGRASI.md section 14.
 */

import type { LeaderboardUpdateEvent, TowerChunkUpdateEvent } from './types.js';

/* ------------------------------------------------------------------ */
/* Quiz                                                                */
/* ------------------------------------------------------------------ */

export const QUIZ_CATEGORIES = [
  'science',
  'geography',
  'history',
  'mathematics',
  'technology',
  'culture',
  'general',
] as const;

export type QuizCategory = (typeof QUIZ_CATEGORIES)[number];

export const QUIZ_DIFFICULTIES = ['easy', 'medium', 'hard'] as const;

export type QuizDifficulty = (typeof QUIZ_DIFFICULTIES)[number];

export type QuizAttemptStatus = 'open' | 'answered' | 'expired';

export type QuizOptionIndex = 0 | 1 | 2 | 3;

export const QUIZ_OPTION_COUNT = 4 as const;

/** Exactly four options. The correct index stays on the server until answered. */
export type QuizOptions = [string, string, string, string];

export type QuizQuestionDto = {
  questionId: string;
  category: QuizCategory;
  difficulty: QuizDifficulty;
  prompt: string;
  options: QuizOptions;
};

export type QuizAttemptDto = {
  attemptId: string;
  status: QuizAttemptStatus;
  question: QuizQuestionDto;
  startedAt: string;
  expiresAt: string;
  answeredAt: string | null;
  chosenOptionIndex: QuizOptionIndex | null;
  /** `null` while open/expired; never reveals the answer before `answeredAt`. */
  correct: boolean | null;
};

export type AnswerQuizAttemptDto = {
  attemptId: string;
  status: 'answered';
  correct: boolean;
  correctOptionIndex: QuizOptionIndex;
  answeredAt: string;
  /** One-time token for `POST /api/challenges`; only issued on a correct answer. */
  challengeToken: string | null;
  challengeTokenExpiresAt: string | null;
};

/* ------------------------------------------------------------------ */
/* Challenge effects                                                   */
/* ------------------------------------------------------------------ */

export const CHALLENGE_EFFECT_KINDS = [
  'knockback',
  'wobble',
  'gravity',
  'stability',
] as const;

export type ChallengeEffectKind = (typeof CHALLENGE_EFFECT_KINDS)[number];

/**
 * A temporary, server-authored effect. `startsAt`/`expiresAt` stay `null` until
 * the target acknowledges with `applied`; effects never touch personal best or
 * verified scores.
 */
export type ChallengeEffectDto = {
  effectId: string;
  kind: ChallengeEffectKind;
  /** Ruleset-bounded intensity in (0, 1]. */
  magnitude: number;
  durationMs: number;
  startsAt: string | null;
  expiresAt: string | null;
};

/* ------------------------------------------------------------------ */
/* Challenges                                                          */
/* ------------------------------------------------------------------ */

export const CHALLENGE_STATUSES = ['pending', 'applied', 'declined', 'expired'] as const;

export type ChallengeStatus = (typeof CHALLENGE_STATUSES)[number];

export type ChallengeParticipantDto = {
  userId: string;
  username: string;
};

export type ChallengeDto = {
  challengeId: string;
  sender: ChallengeParticipantDto;
  target: ChallengeParticipantDto;
  status: ChallengeStatus;
  effect: ChallengeEffectDto;
  createdAt: string;
  /** Inbox expiry while pending; afterwards the challenge can no longer be applied. */
  expiresAt: string;
  acknowledgedAt: string | null;
  resolvedAt: string | null;
};

export type CreateChallengeDto = {
  /** Single-use token returned by a correct quiz answer. */
  token: string;
  targetUserId: string;
};

export type AckChallengeOutcome = 'applied' | 'declined';

export type AckChallengeDto = {
  outcome: AckChallengeOutcome;
};

/* ------------------------------------------------------------------ */
/* Power-ups (contract v1 catalog; endpoints land after quizzes)        */
/* ------------------------------------------------------------------ */

export const POWER_UP_CATEGORIES = ['defensive', 'assistance', 'event'] as const;

export type PowerUpCategory = (typeof POWER_UP_CATEGORIES)[number];

export const POWER_UP_KINDS = [
  'shield',
  'stabilizer',
  'anchor',
  'magnet',
  'slow_motion',
  'preview',
  'special_block',
  'gravity_modifier',
  'precision_drop',
] as const;

export type PowerUpKind = (typeof POWER_UP_KINDS)[number];

export type PowerUpDto = {
  powerUpId: string;
  kind: PowerUpKind;
  name: string;
  description: string;
  category: PowerUpCategory;
  durationMs: number;
  cooldownMs: number;
  usageLimit: number;
};

export type InventoryItemDto = {
  powerUpId: string;
  kind: PowerUpKind;
  quantity: number;
  usesRemaining: number;
  cooldownEndsAt: string | null;
};

export type ActivePowerUpDto = {
  activationId: string;
  powerUpId: string;
  kind: PowerUpKind;
  startedAt: string;
  expiresAt: string;
};

export type PowerUpInventoryDto = { items: InventoryItemDto[]; active: ActivePowerUpDto | null };
export type PowerUpActivationDto = {
  activationId: string;
  powerUp: PowerUpDto;
  startedAt: string;
  expiresAt: string;
  inventory: InventoryItemDto;
};

/* ------------------------------------------------------------------ */
/* Events and rewards                                                  */
/* ------------------------------------------------------------------ */

export const GAME_EVENT_KINDS = ['cosmetic', 'gameplay', 'competitive'] as const;

export type GameEventKind = (typeof GAME_EVENT_KINDS)[number];

export const EVENT_MODIFIER_KINDS = [
  'gravity',
  'block_distribution',
  'special_block',
  'duration',
] as const;

export type EventModifierKind = (typeof EVENT_MODIFIER_KINDS)[number];

export type EventModifierDto = {
  modifierId: string;
  kind: EventModifierKind;
  magnitude: number;
};

export const REWARD_KINDS = ['powerup', 'cosmetic', 'badge'] as const;

export type RewardKind = (typeof REWARD_KINDS)[number];

export const REWARD_STATUSES = ['locked', 'claimable', 'claimed'] as const;

export type RewardStatus = (typeof REWARD_STATUSES)[number];

export type RewardDto = {
  rewardId: string;
  kind: RewardKind;
  status: RewardStatus;
  powerUpKind: PowerUpKind | null;
  amount: number | null;
  claimableAt: string | null;
  claimedAt: string | null;
};

export type GameEventDto = {
  eventId: string;
  slug: string;
  title: string;
  kind: GameEventKind;
  /** Gameplay events must use their own ruleset so scores stay comparable. */
  rulesetId: string;
  startsAt: string;
  endsAt: string;
  modifiers: EventModifierDto[];
  rewards: RewardDto[];
};

export type GameEventView = GameEventDto & { state: 'upcoming' | 'active' | 'ended' };
export type RewardClaimDto = {
  reward: RewardDto;
  powerUp: { kind: PowerUpKind | null; amount: number } | null;
};

/* ------------------------------------------------------------------ */
/* Realtime                                                            */
/* ------------------------------------------------------------------ */

export type SocketTicketDto = {
  /** Opaque, single-use ticket; sent as the first WS message, never in the URL. */
  ticket: string;
  expiresAt: string;
};

export type ChallengeReceivedEvent = { challengeId: string };

export type ChallengeResolvedEvent = {
  challengeId: string;
  status: ChallengeStatus;
};

export type ScoreNewRecordEvent = { scoreId: string };

export type RewardUnlockedEvent = { rewardId: string };

export type GameEventLifecycleEvent = { eventId: string };

/** Server -> client event types from contract section 9. */
export type SocketEventPayloads = {
  'leaderboard:update': LeaderboardUpdateEvent;
  'score:new_record': ScoreNewRecordEvent;
  'challenge:received': ChallengeReceivedEvent;
  'challenge:resolved': ChallengeResolvedEvent;
  'tower:chunk_update': TowerChunkUpdateEvent;
  'event:started': GameEventLifecycleEvent;
  'event:ended': GameEventLifecycleEvent;
  'reward:unlocked': RewardUnlockedEvent;
};

export type SocketEventType = keyof SocketEventPayloads;

/* ------------------------------------------------------------------ */
/* Limits and windows                                                  */
/* ------------------------------------------------------------------ */

/**
 * Initial competitive limits. They are deliberately configurable constants and
 * still need playtest calibration (PRD section 9.5); the server reads them from
 * here so client and tests cannot drift.
 */
export const COMPETITIVE_LIMITS = {
  quiz: {
    attemptTtlMs: 15_000,
    maxAttemptsPerHour: 30,
    /** Questions already served to a player are avoided for this many attempts. */
    recentQuestionWindow: 10,
  },
  challenge: {
    tokenTtlMs: 10 * 60_000,
    inboxTtlMs: 24 * 60 * 60_000,
    senderLimitPer24h: 5,
    targetCooldownMs: 10 * 60_000,
    maxPendingPerTarget: 10,
  },
  effect: {
    minMagnitude: 0.25,
    maxMagnitude: 1,
    minDurationMs: 3_000,
    maxDurationMs: 8_000,
  },
  socketTicketTtlMs: 30_000,
} as const;
