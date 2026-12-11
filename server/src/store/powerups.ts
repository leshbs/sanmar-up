import type {
  PowerUpCategory,
  PowerUpKind,
  PowerUpDto,
  InventoryItemDto,
} from '@sanmar/shared';

/** Catalog entry. Static data, so it lives in code instead of the database. */
export type PowerUpRecord = {
  id: string;
  kind: PowerUpKind;
  name: string;
  description: string;
  category: PowerUpCategory;
  durationMs: number;
  cooldownMs: number;
  /** Uses allowed per rolling 24h window. */
  usageLimit: number;
};

/**
 * One row per activation. The single-active rule is enforced by the adapter:
 * `activatePowerUp` only succeeds while no other activation of the same player
 * is still running.
 */
export type PowerUpActivationRecord = {
  id: string;
  userId: string;
  powerUpId: string;
  powerUpKind: PowerUpKind;
  startedAt: Date;
  /** `startedAt + durationMs`; also the earliest moment the cooldown starts from. */
  expiresAt: Date;
};

export type ActivatePowerUpInput = {
  userId: string;
  powerUp: PowerUpRecord;
  now: Date;
  /** Activations at or after this instant count towards the daily usage limit. */
  usageWindowStart: Date;
};

export interface PowerUpStore {
  /** Catalog lookup; null when the id is unknown. */
  findPowerUp(id: string): Promise<PowerUpRecord | null>;
  /**
   * Activates a power-up atomically. Resolves to null when the player already has
   * another power-up running, the daily limit is exhausted, or the cooldown has
   * not elapsed; the service reports the precise reason from its own pre-check.
   */
  activatePowerUp(input: ActivatePowerUpInput): Promise<PowerUpActivationRecord | null>;
  /** Latest activation of one power-up by one player, used for cooldown/limit. */
  findLatestActivation(
    userId: string,
    powerUpId: string,
  ): Promise<PowerUpActivationRecord | null>;
  countActivationsSince(
    userId: string,
    powerUpId: string,
    since: Date,
  ): Promise<number>;
  /** The activation that is still running for this player, if any. */
  findActiveActivation(userId: string, now: Date): Promise<PowerUpActivationRecord | null>;
  /** Full catalog with this player's usage folded in, in catalog order. */
  listInventory(userId: string, now: Date): Promise<InventoryItemDto[]>;
}
