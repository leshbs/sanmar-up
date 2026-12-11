import type { EventModifierDto, GameEventDto, GameEventKind, RewardDto } from '@sanmar/shared';

export type EventModifierRecord = EventModifierDto;

export type RewardDefinition = {
  /** Stable per event; the public reward id is `rwd_<eventSlug>_<key>`. */
  key: string;
  kind: RewardDto['kind'];
  powerUpKind: RewardDto['powerUpKind'];
  amount: number | null;
  /** Instant when the reward becomes claimable; the claim window ends with the event. */
  claimableAt: Date;
};

export type EventDefinition = {
  /** Public id, `evt_<slug>`. */
  slug: string;
  title: string;
  kind: GameEventKind;
  rulesetId: string;
  startsAt: Date;
  endsAt: Date;
  modifiers: EventModifierRecord[];
  rewards: RewardDefinition[];
};

export type GameEventRecord = EventDefinition & { eventId: string };

export type EventState = 'upcoming' | 'active' | 'ended';

export function eventState(record: GameEventRecord, now: Date): EventState {
  if (now.getTime() < record.startsAt.getTime()) return 'upcoming';
  if (now.getTime() >= record.endsAt.getTime()) return 'ended';
  return 'active';
}

export function eventIdOf(slug: string): string {
  return `evt_${slug}`;
}

export function publicRewardId(eventSlug: string, key: string): string {
  return `rwd_${eventSlug}_${key}`;
}

export function toGameEventDto(record: GameEventRecord, rewards: RewardDto[]): GameEventDto {
  return {
    eventId: record.eventId,
    slug: record.slug,
    title: record.title,
    kind: record.kind,
    rulesetId: record.rulesetId,
    startsAt: record.startsAt.toISOString(),
    endsAt: record.endsAt.toISOString(),
    modifiers: record.modifiers,
    rewards,
  };
}
