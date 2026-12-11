import {
  CHALLENGE_EFFECT_KINDS,
  COMPETITIVE_LIMITS,
  LIMITS,
  type AckChallengeOutcome,
  type ChallengeDto,
  type ChallengeEffectDto,
  type ChallengeEffectKind,
  type ChallengeParticipantDto,
  type ChallengeStatus,
  type CreateChallengeDto,
  type Page,
} from '@sanmar/shared';
import type { Clock } from '../../clock.js';
import { apiErrors } from '../../errors.js';
import type { EventTransport } from '../../events/transport.js';
import { decodeCursor, encodeCursor } from '../../http.js';
import { newId, sha256 } from '../../ids.js';
import type { ChallengeRecord, CompetitiveStore } from '../../store/competitive.js';
import type { Store } from '../../store/types.js';

export type ChallengeActor = {
  id: string;
};

export type ChallengeInboxQuery = {
  status?: ChallengeStatus;
  cursor?: string;
  limit?: number;
};

type EffectRoll = {
  kind: ChallengeEffectKind;
  magnitude: number;
  durationMs: number;
};

/**
 * Deterministic, ruleset-bounded effect roll. The same challenge id always
 * yields the same effect, so a retried `POST /api/challenges` cannot reroll
 * into a stronger hit.
 */
function rollEffect(challengeId: string): EffectRoll {
  const digest = sha256(`challenge:${challengeId}`);
  const kindIndex = Number.parseInt(digest.slice(0, 2), 16) % CHALLENGE_EFFECT_KINDS.length;
  const magnitudeUnit = Number.parseInt(digest.slice(2, 10), 16) / 0xffffffff;
  const durationUnit = Number.parseInt(digest.slice(10, 18), 16) / 0xffffffff;
  const { minMagnitude, maxMagnitude, minDurationMs, maxDurationMs } = COMPETITIVE_LIMITS.effect;
  return {
    kind: CHALLENGE_EFFECT_KINDS[kindIndex]!,
    magnitude: Math.round((minMagnitude + magnitudeUnit * (maxMagnitude - minMagnitude)) * 100) / 100,
    durationMs:
      Math.round((minDurationMs + durationUnit * (maxDurationMs - minDurationMs)) / 100) * 100,
  };
}

/**
 * Asynchronous challenge lifecycle: a correct quiz answer mints a single-use
 * token, the token creates one pending challenge, and only the target can
 * acknowledge it (applied or declined) exactly once. Acknowledgement is the
 * only place where an effect receives start/end timestamps.
 *
 * Ownership stays with D4: challenges are rejected when the target is not a
 * real player, and nothing here writes scores, sessions or personal bests.
 */
export class ChallengeService {
  constructor(
    private readonly store: CompetitiveStore,
    private readonly core: Store,
    private readonly clock: Clock,
    private readonly events: EventTransport,
  ) {}

  async create(actor: ChallengeActor, input: CreateChallengeDto): Promise<ChallengeDto> {
    const now = this.clock.now();
    await this.store.expireOverdueChallenges(now);

    const token = await this.store.findChallengeToken(input.token);
    if (!token) throw apiErrors.notFound('Challenge token not found');
    if (token.userId !== actor.id) throw apiErrors.forbidden();
    if (now.getTime() >= token.expiresAt.getTime()) {
      throw apiErrors.expired('Challenge token has expired');
    }
    if (token.usedAt !== null) throw apiErrors.conflict('Challenge token has already been used');

    if (input.targetUserId === actor.id) {
      throw apiErrors.validation([
        { path: 'targetUserId', message: 'You cannot challenge yourself' },
      ]);
    }
    const target = await this.core.findUserById(input.targetUserId);
    if (!target) throw apiErrors.notFound('Target player not found');

    const since = new Date(now.getTime() - 24 * 60 * 60 * 1000);
    const sentLastDay = await this.store.countChallengesSentSince(actor.id, since);
    if (sentLastDay >= COMPETITIVE_LIMITS.challenge.senderLimitPer24h) {
      throw apiErrors.rateLimited('Daily challenge limit reached, try again later');
    }

    const latest = await this.store.findLatestChallengeForTarget(target.id);
    if (latest) {
      const elapsedMs = now.getTime() - latest.createdAt.getTime();
      const cooldownMs = COMPETITIVE_LIMITS.challenge.targetCooldownMs;
      if (elapsedMs < cooldownMs) {
        throw apiErrors.conflict('Target is under protection cooldown', {
          retryAfterMs: cooldownMs - elapsedMs,
        });
      }
    }

    const alreadyPending = await this.store.findPendingChallengeBetween(actor.id, target.id);
    if (alreadyPending) {
      throw apiErrors.conflict('A challenge to this player is already pending', {
        challengeId: alreadyPending.id,
      });
    }

    const pendingForTarget = await this.store.countPendingChallengesForTarget(target.id);
    if (pendingForTarget >= COMPETITIVE_LIMITS.challenge.maxPendingPerTarget) {
      throw apiErrors.conflict('Target inbox is full, try again later');
    }

    // Atomic gate: only one request can spend this token. The adapter re-checks
    // the quotas above inside the same transaction, so a burst cannot slip past
    // the advisory pre-checks.
    const challengeId = newId('chl');
    const effect = rollEffect(challengeId);
    // The adapter spends the token inside the insert transaction; null means a
    // concurrent request already spent it (or the quotas above were hit).
    const challenge = await this.store.createChallenge({
      tokenId: token.id,
      limits: {
        sentSince: since,
        senderLimitPer24h: COMPETITIVE_LIMITS.challenge.senderLimitPer24h,
        targetCooldownMs: COMPETITIVE_LIMITS.challenge.targetCooldownMs,
        maxPendingPerTarget: COMPETITIVE_LIMITS.challenge.maxPendingPerTarget,
      },
      challenge: {
        id: challengeId,
        senderUserId: actor.id,
        targetUserId: target.id,
        status: 'pending',
        effectId: newId('eff'),
        effectKind: effect.kind,
        effectMagnitude: effect.magnitude,
        effectDurationMs: effect.durationMs,
        createdAt: now,
        expiresAt: new Date(now.getTime() + COMPETITIVE_LIMITS.challenge.inboxTtlMs),
        acknowledgedAt: null,
        resolvedAt: null,
        effectStartsAt: null,
        effectExpiresAt: null,
      },
    });
    if (!challenge) throw apiErrors.conflict('Challenge token has already been used');

    this.events.publish(target.id, {
      eventId: newId('evt'),
      type: 'challenge:received',
      apiVersion: 1,
      occurredAt: now.toISOString(),
      data: { challengeId: challenge.id },
    });

    // Names are resolved from the core store, never cached across requests.
    const cache = new Map<string, string>();
    return this.toDto(challenge, cache);
  }

  async get(actorId: string, challengeId: string): Promise<ChallengeDto> {
    const now = this.clock.now();
    await this.store.expireOverdueChallenges(now);
    const challenge = await this.store.findChallenge(challengeId);
    if (!challenge) throw apiErrors.notFound('Challenge not found');
    if (challenge.senderUserId !== actorId && challenge.targetUserId !== actorId) {
      throw apiErrors.forbidden();
    }
    return this.toDto(challenge);
  }

  async inbox(actorId: string, query: ChallengeInboxQuery): Promise<Page<ChallengeDto>> {
    const now = this.clock.now();
    await this.store.expireOverdueChallenges(now);
    const offset = decodeCursor(query.cursor);
    const limit = query.limit ?? LIMITS.defaultPageLimit;
    const { items, total } = await this.store.listChallengesForTarget(
      actorId,
      query.status,
      offset,
      limit,
    );
    const cache = new Map<string, string>();
    return {
      items: await Promise.all(items.map((item) => this.toDto(item, cache))),
      nextCursor: offset + limit < total ? encodeCursor(offset + limit) : null,
    };
  }

  async ack(
    actorId: string,
    challengeId: string,
    outcome: AckChallengeOutcome,
  ): Promise<ChallengeDto> {
    const now = this.clock.now();
    await this.store.expireOverdueChallenges(now);

    const challenge = await this.store.findChallenge(challengeId);
    if (!challenge) throw apiErrors.notFound('Challenge not found');
    if (challenge.targetUserId !== actorId) {
      throw apiErrors.forbidden('Only the target player can acknowledge this challenge');
    }
    if (challenge.status === 'expired') throw apiErrors.expired('Challenge has expired');
    if (challenge.status !== 'pending') {
      if (challenge.status === outcome) return this.toDto(challenge);
      throw apiErrors.conflict('Challenge was already resolved with a different outcome', {
        status: challenge.status,
      });
    }

    const resolved = await this.store.resolvePendingChallenge(challenge.id, {
      status: outcome,
      acknowledgedAt: now,
      resolvedAt: now,
      effectStartsAt: outcome === 'applied' ? now : null,
      effectExpiresAt:
        outcome === 'applied' ? new Date(now.getTime() + challenge.effectDurationMs) : null,
    });

    if (!resolved) {
      // A concurrent acknowledgement won the race; replay the stored outcome.
      const current = await this.store.findChallenge(challenge.id);
      if (!current) throw apiErrors.notFound('Challenge not found');
      if (current.status === 'expired') throw apiErrors.expired('Challenge has expired');
      if (current.status === outcome) return this.toDto(current);
      throw apiErrors.conflict('Challenge was already resolved with a different outcome', {
        status: current.status,
      });
    }

    this.events.publish(resolved.senderUserId, {
      eventId: newId('evt'),
      type: 'challenge:resolved',
      apiVersion: 1,
      occurredAt: now.toISOString(),
      data: { challengeId: resolved.id, status: resolved.status },
    });

    return this.toDto(resolved);
  }

  private async toDto(
    record: ChallengeRecord,
    cache: Map<string, string> = new Map(),
  ): Promise<ChallengeDto> {
    const [sender, target] = await Promise.all([
      this.participant(record.senderUserId, cache),
      this.participant(record.targetUserId, cache),
    ]);
    const effect: ChallengeEffectDto = {
      effectId: record.effectId,
      kind: record.effectKind,
      magnitude: record.effectMagnitude,
      durationMs: record.effectDurationMs,
      startsAt: record.effectStartsAt === null ? null : record.effectStartsAt.toISOString(),
      expiresAt: record.effectExpiresAt === null ? null : record.effectExpiresAt.toISOString(),
    };
    return {
      challengeId: record.id,
      sender,
      target,
      status: record.status,
      effect,
      createdAt: record.createdAt.toISOString(),
      expiresAt: record.expiresAt.toISOString(),
      acknowledgedAt:
        record.acknowledgedAt === null ? null : record.acknowledgedAt.toISOString(),
      resolvedAt: record.resolvedAt === null ? null : record.resolvedAt.toISOString(),
    };
  }

  private async participant(
    userId: string,
    cache: Map<string, string>,
  ): Promise<ChallengeParticipantDto> {
    const cached = cache.get(userId);
    if (cached !== undefined) return { userId, username: cached };
    const user = await this.core.findUserById(userId);
    const username = user ? user.username : 'unknown';
    cache.set(userId, username);
    return { userId, username };
  }
}
