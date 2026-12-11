/**
 * Challenge effects and power-ups reach gameplay as `AuthorizedEffect`s.
 *
 * D5 owns the server side: challenges carry a `ChallengeEffectDto`, whose
 * `startsAt`/`expiresAt` stay null until the target acknowledges with `applied`.
 * D2 owns gameplay: `GameplayEngine.applyAuthorizedEffect` expects the start of
 * the window in `expiresAt` and clamps the duration with the ruleset.
 *
 * Both callers therefore go through the two mappers below instead of copying
 * timestamps around. Nothing here touches personal best or verified scores.
 */
import {
  type AuthorizedEffect,
  type CHALLENGE_EFFECT_KINDS,
  type ChallengeEffectDto,
  type EffectResult,
  type PowerUpDto,
} from '@sanmar/shared';

export type ChallengeEffectKind = (typeof CHALLENGE_EFFECT_KINDS)[number];

export type AuthorizedEffectInput = Pick<
  AuthorizedEffect,
  'effectId' | 'kind' | 'durationMs' | 'expiresAt'
> & { magnitude?: number; parameters?: unknown; startsAt?: string | null };

/**
 * `null` until the target acknowledges, so a pending challenge never yields an
 * effect. A resolved-declined challenge yields null as well.
 */
export function challengeEffectInput(
  effect: ChallengeEffectDto,
): AuthorizedEffectInput | null {
  if (effect.expiresAt === null) return null;
  return {
    effectId: effect.effectId,
    kind: effect.kind,
    magnitude: effect.magnitude,
    durationMs: effect.durationMs,
    startsAt: effect.startsAt,
    expiresAt: effect.expiresAt,
  };
}

export type PowerUpActivationInput = {
  activationId: string;
  powerUp: PowerUpDto;
  startedAt: string;
  expiresAt: string;
};

/**
 * A power-up is an effect too: the server reports which one is running and until
 * when, and the catalog entry supplies the kind and duration. Kinds D2 does not
 * map yet (`magnet`, `special_block`, `precision_drop`) come back `UNSUPPORTED`
 * instead of being silently ignored.
 */
export function powerUpEffectInput(
  activation: PowerUpActivationInput,
): AuthorizedEffectInput {
  return {
    effectId: activation.activationId,
    kind: activation.powerUp.kind,
    durationMs: activation.powerUp.durationMs,
    startsAt: activation.startedAt,
    expiresAt: activation.expiresAt,
  };
}

/**
 * Maps a D5 payload onto D2's contract and returns D2's verdict unchanged, so
 * callers can tell `APPLIED` from `ALREADY_APPLIED`, `EXPIRED` or `UNSUPPORTED`.
 */
export function applyEffectInput(
  apply: (effect: AuthorizedEffect) => EffectResult,
  input: AuthorizedEffectInput,
): EffectResult {
  return apply(input as AuthorizedEffect);
}