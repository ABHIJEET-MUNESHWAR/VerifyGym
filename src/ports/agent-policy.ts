import type { Environment } from "../domain/environment.js";
import type { Step } from "../domain/episode.js";

/**
 * Optional driven port for auto-rollout: a policy that, given the environment
 * and the observation so far, proposes the next action. Used by the self-play
 * rollout use-case. External/model-backed implementations must go through the
 * resilience layer.
 */
export interface AgentPolicy {
  readonly name: string;
  act(env: Environment, history: readonly Step[]): Promise<{ action: string; args: Record<string, unknown>; done: boolean; answer?: string }>;
}
