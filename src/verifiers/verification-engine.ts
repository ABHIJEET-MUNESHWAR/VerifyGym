import type { VerifierSpec } from "../domain/verifier.js";
import type { EpisodeResult } from "../domain/episode.js";
import { aggregateReward, type RewardComponent, type RewardReport } from "../domain/reward.js";
import type { Clock } from "../ports/clock.js";
import { evaluateLeaf } from "./leaf-verifiers.js";

/**
 * The verification engine turns a declarative {@link VerifierSpec} into a
 * scalar reward. Leaf specs are scored directly; a `composite` spec is a
 * weighted mean of its members. The result is a fully-explained
 * {@link RewardReport} — the auditable, deterministic reward that RLVR needs.
 */
export class VerificationEngine {
  constructor(private readonly clock: Clock) {}

  verify(spec: VerifierSpec, result: EpisodeResult, passThreshold: number): RewardReport {
    const components = this.componentsFor(spec, result);
    return aggregateReward(components, passThreshold, this.clock.now());
  }

  private componentsFor(spec: VerifierSpec, result: EpisodeResult): RewardComponent[] {
    if (spec.kind === "composite") {
      return spec.members.map((m) => {
        const outcome = evaluateLeaf(m.verifier, result);
        return {
          kind: m.verifier.kind,
          weight: m.weight,
          reward: outcome.reward,
          detail: outcome.detail,
        };
      });
    }
    const outcome = evaluateLeaf(spec, result);
    return [{ kind: spec.kind, weight: 1, reward: outcome.reward, detail: outcome.detail }];
  }
}
