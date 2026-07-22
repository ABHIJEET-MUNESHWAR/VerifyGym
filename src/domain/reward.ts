/**
 * The reward breakdown produced by verification. `components` explains how the
 * scalar reward was composed, which is essential for debugging RLVR pipelines.
 */
export interface RewardComponent {
  readonly kind: string;
  readonly weight: number;
  readonly reward: number;
  readonly detail: string;
}

export interface RewardReport {
  readonly reward: number; // aggregate scalar in [0, 1]
  readonly solved: boolean; // reward >= environment passThreshold
  readonly components: readonly RewardComponent[];
  readonly verifiedAt: Date;
}

/** Weighted mean of components, clamped to [0, 1]. */
export function aggregateReward(
  components: readonly RewardComponent[],
  passThreshold: number,
  verifiedAt: Date,
): RewardReport {
  const totalWeight = components.reduce((s, c) => s + c.weight, 0);
  const reward =
    totalWeight === 0
      ? 0
      : clamp01(components.reduce((s, c) => s + c.weight * c.reward, 0) / totalWeight);
  return { reward, solved: reward >= passThreshold, components, verifiedAt };
}

export function clamp01(x: number): number {
  if (Number.isNaN(x)) return 0;
  return Math.min(1, Math.max(0, x));
}
