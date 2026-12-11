import type { RewardDto, RewardStatus } from '@sanmar/shared';

/** Per player claim history. One row per claimed reward. */
export type RewardClaimRecord = {
  id: string;
  userId: string;
  rewardId: string;
  claimedAt: Date;
};

export type RewardView = {
  rewardId: string;
  kind: RewardDto['kind'];
  status: RewardStatus;
  powerUpKind: RewardDto['powerUpKind'];
  amount: number | null;
  claimableAt: string | null;
  claimedAt: string | null;
};

export interface RewardStore {
  findByUser(userId: string, rewardId: string): Promise<RewardClaimRecord | null>;
  listByUser(userId: string): Promise<RewardClaimRecord[]>;
  /**
   * Records the claim atomically. Resolves to false when the reward was already
   * claimed, including by a concurrent request.
   */
  recordClaim(claim: RewardClaimRecord): Promise<boolean>;
}
