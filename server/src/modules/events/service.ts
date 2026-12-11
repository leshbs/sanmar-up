import { DEFAULT_RULESET_ID, getRuleset, type GameEventView, type RewardClaimDto, type RewardDto, type RewardStatus } from '@sanmar/shared';
import type { Clock } from '../../clock.js';
import { apiErrors } from '../../errors.js';
import { newId } from '../../ids.js';
import type { RewardStore } from '../../store/rewards.js';
import { EVENT_CATALOG } from './catalog.js';
import {
  eventState,
  publicRewardId,
  toGameEventDto,
  type GameEventRecord,
  type RewardDefinition,
} from './definitions.js';

function statusOf(
  definition: RewardDefinition,
  event: GameEventRecord,
  now: Date,
  claimedAt: Date | null,
): RewardStatus {
  if (claimedAt) return 'claimed';
  if (now.getTime() < definition.claimableAt.getTime()) return 'locked';
  if (now.getTime() >= event.endsAt.getTime()) return 'locked';
  return 'claimable';
}

/**
 * Events are configuration (PRD 11.3) and rewards are derived from it, so this
 * service only needs the clock plus the claim table. Reward status is computed
 * on read, which keeps `locked` honest even when a player reloads the client.
 */
export class EventService {
  constructor(
    private readonly store: RewardStore,
    private readonly clock: Clock,
    private readonly catalog: readonly GameEventRecord[] = EVENT_CATALOG,
  ) {
    for (const event of catalog) {
      if (event.kind === 'gameplay' && (event.rulesetId === DEFAULT_RULESET_ID || !getRuleset(event.rulesetId))) {
        throw new Error(`Gameplay event ${event.slug} requires a registered, separate ruleset`);
      }
    }
  }

  list(): GameEventView[] {
    const now = this.clock.now();
    return this.catalog
      .filter((event) => now.getTime() < event.endsAt.getTime())
      .sort((left, right) => left.startsAt.getTime() - right.startsAt.getTime())
      .map((event) => ({ ...toGameEventDto(event, this.rewardsFor(event, null, now)), state: eventState(event, now) }));
  }

  async get(eventId: string): Promise<GameEventView> {
    const now = this.clock.now();
    const event = this.find(eventId);
    return { ...toGameEventDto(event, this.rewardsFor(event, null, now)), state: eventState(event, now) };
  }

  /** Rewards of one player, active and upcoming events only, newest event first. */
  async listRewards(userId: string): Promise<RewardDto[]> {
    const now = this.clock.now();
    const claims = await this.store.listByUser(userId);
    const claimedByReward = new Map(claims.map((claim) => [claim.rewardId, claim.claimedAt]));
    const rewards: RewardDto[] = [];
    for (const event of this.catalog) {
      if (eventState(event, now) === 'ended') continue;
      rewards.push(...this.rewardsFor(event, claimedByReward, now));
    }
    return rewards;
  }

  async claim(userId: string, rewardId: string): Promise<RewardClaimDto> {
    const now = this.clock.now();
    const found = this.findReward(rewardId);
    const existing = await this.store.findByUser(userId, rewardId);

    if (existing) {
      // Replaying a claim is idempotent: the same answer, no new row.
      return {
        reward: this.toRewardDto(found.event, found.reward, existing.claimedAt, now),
        powerUp:
          found.reward.kind === 'powerup' && found.reward.powerUpKind
            ? { kind: found.reward.powerUpKind, amount: found.reward.amount ?? 1 }
            : null,
      };
    }

    const status = statusOf(found.reward, found.event, now, null);
    if (status === 'locked') {
      throw apiErrors.conflict('reward belum bisa diambil', {
        rewardId,
        claimableAt: found.reward.claimableAt.toISOString(),
        eventEndsAt: found.event.endsAt.toISOString(),
      });
    }

    const recorded = await this.store.recordClaim({
      id: newId('rwc'),
      userId,
      rewardId,
      claimedAt: now,
    });
    if (!recorded) {
      // Lost a race with another request from the same player: same outcome.
      const winner = await this.store.findByUser(userId, rewardId);
      return {
        reward: this.toRewardDto(found.event, found.reward, winner?.claimedAt ?? now, now),
        powerUp: null,
      };
    }

    return {
      reward: this.toRewardDto(found.event, found.reward, now, now),
      powerUp:
        found.reward.kind === 'powerup' && found.reward.powerUpKind
          ? { kind: found.reward.powerUpKind, amount: found.reward.amount ?? 1 }
          : null,
    };
  }

  private find(eventId: string): GameEventRecord {
    const event = this.catalog.find(
      (candidate) => candidate.eventId === eventId || candidate.slug === eventId,
    );
    if (!event) throw apiErrors.notFound('event tidak ditemukan');
    return event;
  }

  private findReward(rewardId: string): { event: GameEventRecord; reward: RewardDefinition } {
    for (const event of this.catalog) {
      const reward = event.rewards.find(
        (candidate) => publicRewardId(event.slug, candidate.key) === rewardId,
      );
      if (reward) return { event, reward };
    }
    throw apiErrors.notFound('reward tidak ditemukan');
  }

  private rewardsFor(
    event: GameEventRecord,
    claimedByReward: Map<string, Date> | null,
    now: Date,
  ): RewardDto[] {
    return event.rewards.map((reward) =>
      this.toRewardDto(event, reward, claimedByReward?.get(publicRewardId(event.slug, reward.key)) ?? null, now),
    );
  }

  private toRewardDto(
    event: GameEventRecord,
    reward: RewardDefinition,
    claimedAt: Date | null,
    now: Date,
  ): RewardDto {
    return {
      rewardId: publicRewardId(event.slug, reward.key),
      kind: reward.kind,
      status: statusOf(reward, event, now, claimedAt),
      powerUpKind: reward.powerUpKind,
      amount: reward.amount,
      claimableAt: reward.claimableAt.toISOString(),
      claimedAt: claimedAt ? claimedAt.toISOString() : null,
    };
  }
}
