import { z } from "zod";
import { VerifierSpec } from "./verifier.js";
import type { EnvironmentId } from "./ids.js";

/** A single action the environment permits an agent to take. */
export const ActionSpec = z.object({
  name: z.string().min(1).max(64),
  description: z.string().min(1).max(512),
  argsSchema: z.record(z.unknown()).default({}),
});
export type ActionSpec = z.infer<typeof ActionSpec>;

/**
 * Input accepted at the environment-registration boundary (validated, no id).
 */
export const RegisterEnvironmentInput = z.object({
  name: z.string().min(3).max(160),
  description: z.string().max(2000).default(""),
  prompt: z.string().min(1).max(8000),
  actionSpace: z.array(ActionSpec).min(1).max(64),
  initialObservation: z.record(z.unknown()).default({}),
  verifier: VerifierSpec,
  passThreshold: z.number().min(0).max(1).default(1),
  maxSteps: z.number().int().positive().max(1000).default(50),
  tags: z.array(z.string().min(1).max(40)).max(20).default([]),
});
export type RegisterEnvironmentInput = z.infer<typeof RegisterEnvironmentInput>;

type RegisterOut = z.infer<typeof RegisterEnvironmentInput>;

/** A registered environment aggregate. */
export interface Environment {
  readonly id: EnvironmentId;
  readonly name: string;
  readonly description: string;
  readonly prompt: string;
  readonly actionSpace: RegisterOut["actionSpace"];
  readonly initialObservation: RegisterOut["initialObservation"];
  readonly verifier: RegisterOut["verifier"];
  readonly passThreshold: number;
  readonly maxSteps: number;
  readonly tags: readonly string[];
  readonly version: number;
  readonly createdAt: Date;
}
