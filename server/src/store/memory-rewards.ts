import type { RewardClaimRecord, RewardStore } from './rewards.js';

export class MemoryRewardStore implements RewardStore {
  private readonly claims = new Map<string, RewardClaimRecord>();

  private static key(userId: string, rewardId: string): string {
    return `${userId}\u0000${rewardId}`;
  }

  async findByUser(userId: string, rewardId: string): Promise<RewardClaimRecord | null> {
    const claim = this.claims.get(MemoryRewardStore.key(userId, rewardId));
    return claim ? { ...claim } : null;
  }

  async listByUser(userId: string): Promise<RewardClaimRecord[]> {
    return [...this.claims.values()]
      .filter((claim) => claim.userId === userId)
      .map((claim) => ({ ...claim }));
  }

  async recordClaim(claim: RewardClaimRecord): Promise<boolean> {
    const key = MemoryRewardStore.key(claim.userId, claim.rewardId);
    // Synchronous check-and-set: a second concurrent claim cannot also succeed.
    if (this.claims.has(key)) return false;
    this.claims.set(key, { ...claim });
    return true;
  }
}
