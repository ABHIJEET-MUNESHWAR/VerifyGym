import { z } from "zod";
import type { AgentId, EnvironmentId, EpisodeId } from "./ids.js";

/** One executed step: the action taken and the observation returned. */
export const Step = z.object({
  action: z.string().min(1),
  args: z.record(z.unknown()).default({}),
  observation: z.record(z.unknown()).default({}),
  reward: z.number().default(0),
});
export type Step = z.infer<typeof Step>;

/**
 * Episode lifecycle — an explicit finite state machine. An episode is created,
 * runs (accepting steps), terminates (agent declares completion), and is then
 * verified into a scalar reward. Illegal transitions are rejected, never
 * silently applied.
 */
export const EpisodeStatus = z.enum([
  "RUNNING",
  "TERMINATED",
  "VERIFIED",
  "ABORTED",
]);
export type EpisodeStatus = z.infer<typeof EpisodeStatus>;

const TRANSITIONS: Readonly<Record<EpisodeStatus, readonly EpisodeStatus[]>> = {
  RUNNING: ["RUNNING", "TERMINATED", "ABORTED"],
  TERMINATED: ["VERIFIED", "ABORTED"],
  VERIFIED: [],
  ABORTED: [],
};

export function canTransition(from: EpisodeStatus, to: EpisodeStatus): boolean {
  return TRANSITIONS[from].includes(to);
}

/** The final result an agent submits before verification. */
export const EpisodeResult = z.object({
  answer: z.string().default(""),
  state: z.record(z.unknown()).default({}),
});
export type EpisodeResult = z.infer<typeof EpisodeResult>;

export interface Episode {
  readonly id: EpisodeId;
  readonly environmentId: EnvironmentId;
  readonly agentId: AgentId;
  readonly status: EpisodeStatus;
  readonly steps: readonly Step[];
  readonly result: EpisodeResult;
  readonly reward: number;
  readonly solved: boolean;
  readonly startedAt: Date;
  readonly updatedAt: Date;
}
