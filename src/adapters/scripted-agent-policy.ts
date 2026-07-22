import type { AgentPolicy } from "../ports/agent-policy.js";
import type { Environment } from "../domain/environment.js";
import type { Step } from "../domain/episode.js";

/**
 * A deterministic, offline agent policy for self-play rollouts and tests. It
 * walks the environment's action space once, then declares completion, echoing
 * any `expected` answer embedded in the initial observation. Replace with a
 * model-backed policy (behind the resilience layer) in production.
 */
export class ScriptedAgentPolicy implements AgentPolicy {
  readonly name = "scripted";

  async act(
    env: Environment,
    history: readonly Step[],
  ): Promise<{ action: string; args: Record<string, unknown>; done: boolean; answer?: string }> {
    const next = env.actionSpace[history.length];
    if (next) {
      return { action: next.name, args: {}, done: false };
    }
    const answer = String(env.initialObservation["expectedAnswer"] ?? "");
    return { action: "submit", args: {}, done: true, answer };
  }
}
