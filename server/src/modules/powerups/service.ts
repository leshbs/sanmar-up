import type { InventoryItemDto, PowerUpDto } from '@sanmar/shared';
import type { Clock } from '../../clock.js';
import { apiErrors } from '../../errors.js';
import type { PowerUpStore } from '../../store/powerups.js';
import { POWER_UP_CATALOG, toPowerUpDto } from './bank.js';

export type PowerUpActor = { id: string };

export type ActivePowerUpDto = {
  activationId: string;
  powerUpId: string;
  kind: PowerUpDto['kind'];
  startedAt: string;
  expiresAt: string;
};

export type PowerUpInventoryDto = {
  items: InventoryItemDto[];
  /** Only one power-up can run at a time, so this is a single record or null. */
  active: ActivePowerUpDto | null;
};

export type PowerUpActivationDto = {
  activationId: string;
  powerUp: PowerUpDto;
  startedAt: string;
  expiresAt: string;
  inventory: InventoryItemDto;
};

/** Rolling window for the per power-up usage limit. */
const USAGE_WINDOW_MS = 86_400_000;

function activeDto(record: {
  id: string;
  powerUpId: string;
  powerUpKind: PowerUpDto['kind'];
  startedAt: Date;
  expiresAt: Date;
}): ActivePowerUpDto {
  return {
    activationId: record.id,
    powerUpId: record.powerUpId,
    kind: record.powerUpKind,
    startedAt: record.startedAt.toISOString(),
    expiresAt: record.expiresAt.toISOString(),
  };
}

/**
 * Power-ups as data plus three rules: a player runs at most one power-up at a
 * time, each power-up has a cooldown, and each has a rolling 24h usage limit.
 * The injected clock decides every timestamp, so tests stay deterministic.
 *
 * Nothing here touches sessions, scores or the tower: D2 owns gameplay effects,
 * so the server only reports which power-up is running and until when.
 */
export class PowerUpService {
  constructor(
    private readonly store: PowerUpStore,
    private readonly clock: Clock,
  ) {}

  list(): PowerUpDto[] {
    return POWER_UP_CATALOG.map((entry) => toPowerUpDto(entry));
  }

  async get(powerUpId: string): Promise<PowerUpDto> {
    const record = await this.store.findPowerUp(powerUpId);
    if (!record) throw apiErrors.notFound('power-up tidak ditemukan');
    return toPowerUpDto(record);
  }

  async inventory(userId: string): Promise<PowerUpInventoryDto> {
    const now = this.clock.now();
    const items = await this.store.listInventory(userId, now);
    const running = await this.store.findActiveActivation(userId, now);
    return { items, active: running ? activeDto(running) : null };
  }

  async activate(userId: string, powerUpId: string): Promise<PowerUpActivationDto> {
    const record = await this.store.findPowerUp(powerUpId);
    if (!record) throw apiErrors.notFound('power-up tidak ditemukan');
    const now = this.clock.now();

    const running = await this.store.findActiveActivation(userId, now);
    if (running) {
      throw apiErrors.conflict('masih ada power-up lain yang aktif', {
        activePowerUpId: running.powerUpId,
        retryAfterMs: Math.max(running.expiresAt.getTime() - now.getTime(), 0),
      });
    }

    const usageWindowStart = new Date(now.getTime() - USAGE_WINDOW_MS);
    const usedInWindow = await this.store.countActivationsSince(
      userId,
      record.id,
      usageWindowStart,
    );
    if (usedInWindow >= record.usageLimit) {
      throw apiErrors.rateLimited('batas pemakaian power-up ini sudah habis', {
        powerUpId: record.id,
        usageLimit: record.usageLimit,
        retryAfterMs: USAGE_WINDOW_MS,
      });
    }

    const latest = await this.store.findLatestActivation(userId, record.id);
    if (latest) {
      const readyAt = latest.startedAt.getTime() + record.cooldownMs;
      if (readyAt > now.getTime()) {
        throw apiErrors.conflict('power-up masih dalam cooldown', {
          powerUpId: record.id,
          retryAfterMs: readyAt - now.getTime(),
        });
      }
    }

    // The store re-checks every rule atomically; a null here means another
    // request won the race, which is a conflict, not a server error.
    const activation = await this.store.activatePowerUp({
      userId,
      powerUp: record,
      now,
      usageWindowStart,
    });
    if (!activation) throw apiErrors.conflict('power-up tidak bisa diaktifkan sekarang');

    const items = await this.store.listInventory(userId, now);
    const inventory = items.find((item) => item.powerUpId === record.id);
    if (!inventory) throw apiErrors.internal('inventory power-up tidak ditemukan');
    return {
      activationId: activation.id,
      powerUp: toPowerUpDto(record),
      startedAt: activation.startedAt.toISOString(),
      expiresAt: activation.expiresAt.toISOString(),
      inventory,
    };
  }
}
