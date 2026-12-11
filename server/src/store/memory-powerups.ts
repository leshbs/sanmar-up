import type { InventoryItemDto, PowerUpDto } from '@sanmar/shared';
import type {
  ActivatePowerUpInput,
  PowerUpActivationRecord,
  PowerUpRecord,
  PowerUpStore,
} from './powerups.js';

/**
 * In-memory power-up store. Activations are kept per player so the daily limit,
 * cooldown and single-active rule can be checked without a database.
 */
export class MemoryPowerUpStore implements PowerUpStore {
  private readonly catalog: PowerUpRecord[];
  private readonly activations: PowerUpActivationRecord[] = [];

  constructor(catalog: readonly PowerUpRecord[]) {
    this.catalog = catalog.map((entry) => ({ ...entry }));
  }

  async findPowerUp(id: string): Promise<PowerUpRecord | null> {
    const entry = this.catalog.find((candidate) => candidate.id === id);
    return entry ? { ...entry } : null;
  }

  async activatePowerUp(input: ActivatePowerUpInput): Promise<PowerUpActivationRecord | null> {
    // Perform all reads and the write in one synchronous turn: awaiting even an
    // already-resolved promise here permits another activation to interleave.
    const running = this.activations.find((record) =>
      record.userId === input.userId && record.expiresAt.getTime() > input.now.getTime());
    if (running) return null;

    const matching = this.activations.filter((record) =>
      record.userId === input.userId && record.powerUpId === input.powerUp.id);
    const usedInWindow = matching.filter((record) =>
      record.startedAt.getTime() >= input.usageWindowStart.getTime()).length;
    if (usedInWindow >= input.powerUp.usageLimit) return null;

    const latest = matching.reduce<PowerUpActivationRecord | null>((previous, record) =>
      !previous || record.startedAt.getTime() >= previous.startedAt.getTime() ? record : previous, null);
    if (latest) {
      const readyAt = latest.startedAt.getTime() + input.powerUp.cooldownMs;
      if (readyAt > input.now.getTime()) return null;
    }

    const record: PowerUpActivationRecord = {
      id: `pua_${String(this.activations.length + 1).padStart(8, '0')}`,
      userId: input.userId,
      powerUpId: input.powerUp.id,
      powerUpKind: input.powerUp.kind,
      startedAt: input.now,
      expiresAt: new Date(input.now.getTime() + input.powerUp.durationMs),
    };
    this.activations.push(record);
    return { ...record };
  }

  async findLatestActivation(
    userId: string,
    powerUpId: string,
  ): Promise<PowerUpActivationRecord | null> {
    let latest: PowerUpActivationRecord | null = null;
    for (const record of this.activations) {
      if (record.userId !== userId || record.powerUpId !== powerUpId) continue;
      if (!latest || record.startedAt.getTime() >= latest.startedAt.getTime()) latest = record;
    }
    return latest ? { ...latest } : null;
  }

  async countActivationsSince(
    userId: string,
    powerUpId: string,
    since: Date,
  ): Promise<number> {
    return this.activations.filter(
      (record) =>
        record.userId === userId &&
        record.powerUpId === powerUpId &&
        record.startedAt.getTime() >= since.getTime(),
    ).length;
  }

  async findActiveActivation(
    userId: string,
    now: Date,
  ): Promise<PowerUpActivationRecord | null> {
    const running = this.activations.find(
      (record) => record.userId === userId && record.expiresAt.getTime() > now.getTime(),
    );
    return running ? { ...running } : null;
  }

  async listInventory(userId: string, now: Date): Promise<InventoryItemDto[]> {
    const windowStart = new Date(now.getTime() - 86_400_000);
    const items: InventoryItemDto[] = [];
    for (const powerUp of this.catalog) {
      const latest = await this.findLatestActivation(userId, powerUp.id);
      const usedInWindow = await this.countActivationsSince(userId, powerUp.id, windowStart);
      const remaining = Math.max(powerUp.usageLimit - usedInWindow, 0);
      const cooldownEndsAt = latest
        ? new Date(latest.startedAt.getTime() + powerUp.cooldownMs)
        : null;
      items.push({
        powerUpId: powerUp.id,
        kind: powerUp.kind,
        quantity: remaining,
        usesRemaining: remaining,
        cooldownEndsAt:
          cooldownEndsAt && cooldownEndsAt.getTime() > now.getTime()
            ? cooldownEndsAt.toISOString()
            : null,
      });
    }
    return items;
  }
}

export function powerUpDto(record: PowerUpRecord): PowerUpDto {
  return {
    powerUpId: record.id,
    kind: record.kind,
    name: record.name,
    description: record.description,
    category: record.category,
    durationMs: record.durationMs,
    cooldownMs: record.cooldownMs,
    usageLimit: record.usageLimit,
  };
}
