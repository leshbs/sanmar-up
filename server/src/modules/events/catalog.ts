import type { EventDefinition, GameEventRecord } from './definitions.js';
import { eventIdOf } from './definitions.js';

/**
 * Launch catalog. Only cosmetic events exist today: gameplay events need their
 * own ruleset and leaderboard approved with D2 + D4 (PRD 11.3), so the server
 * never ships a physics change nobody agreed on.
 *
 * Dates are placeholders for the playtest window and are documented in
 * `docs/HANDOFF-D5.md` as numbers the team must confirm.
 */
const DEFINITIONS: EventDefinition[] = [
  {
    slug: 'neon_night',
    title: 'Neon Night',
    kind: 'cosmetic',
    rulesetId: 'standard',
    startsAt: new Date('2026-01-01T00:00:00.000Z'),
    endsAt: new Date('2026-01-08T00:00:00.000Z'),
    modifiers: [],
    rewards: [
      {
        key: 'login_badge',
        kind: 'badge',
        powerUpKind: null,
        amount: null,
        claimableAt: new Date('2026-01-01T00:00:00.000Z'),
      },
      {
        key: 'neon_theme',
        kind: 'cosmetic',
        powerUpKind: null,
        amount: 1,
        claimableAt: new Date('2026-01-03T00:00:00.000Z'),
      },
    ],
  },
  {
    slug: 'quiz_festival',
    title: 'Quiz Festival',
    kind: 'competitive',
    rulesetId: 'standard',
    startsAt: new Date('2026-01-10T00:00:00.000Z'),
    endsAt: new Date('2026-01-17T00:00:00.000Z'),
    modifiers: [],
    rewards: [
      {
        key: 'shield_x3',
        kind: 'powerup',
        powerUpKind: 'shield',
        amount: 3,
        claimableAt: new Date('2026-01-10T00:00:00.000Z'),
      },
      {
        key: 'festival_badge',
        kind: 'badge',
        powerUpKind: null,
        amount: null,
        claimableAt: new Date('2026-01-10T00:00:00.000Z'),
      },
    ],
  },
];

export const EVENT_CATALOG: readonly GameEventRecord[] = DEFINITIONS.map((definition) => ({
  ...definition,
  eventId: eventIdOf(definition.slug),
}));
