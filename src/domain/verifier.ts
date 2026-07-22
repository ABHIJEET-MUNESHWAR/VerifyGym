import { z } from "zod";

/**
 * Verifier specifications — the *verifiable reward* contract of an environment.
 * Each spec is declarative data; the actual scoring lives in a Strategy
 * (`src/verifiers`) selected by `kind`. Keeping the spec pure data means an
 * environment can be persisted, versioned, and transmitted over GraphQL.
 */
export const VerifierKind = z.enum([
  "exact_match", // final answer equals expected (optionally normalized)
  "numeric_tolerance", // |answer - expected| <= tolerance
  "regex", // final answer matches a regular expression
  "state_predicate", // final state is a superset of an expected key/value map
  "composite", // weighted combination of sub-verifiers
]);
export type VerifierKind = z.infer<typeof VerifierKind>;

/** A leaf (non-composite) verifier. */
export const LeafVerifier = z.object({
  kind: z.enum(["exact_match", "numeric_tolerance", "regex", "state_predicate"]),
  // Which field of the episode result to read: "answer" (string) or "state".
  field: z.enum(["answer", "state"]).default("answer"),
  expected: z.unknown().optional(),
  tolerance: z.number().nonnegative().default(0),
  pattern: z.string().optional(),
  caseSensitive: z.boolean().default(false),
  trim: z.boolean().default(true),
});
export type LeafVerifier = z.infer<typeof LeafVerifier>;

export const WeightedVerifier = z.object({
  weight: z.number().positive().max(100).default(1),
  verifier: LeafVerifier,
});
export type WeightedVerifier = z.infer<typeof WeightedVerifier>;

/** Composite verifier: weighted mean of leaf verifiers. */
export const CompositeVerifier = z.object({
  kind: z.literal("composite"),
  members: z.array(WeightedVerifier).min(1, "composite needs at least one member"),
});
export type CompositeVerifier = z.infer<typeof CompositeVerifier>;

export const VerifierSpec = z.union([LeafVerifier, CompositeVerifier]);
export type VerifierSpec = z.infer<typeof VerifierSpec>;

/** Success threshold: reward >= threshold counts as "solved". */
export const PassThreshold = z.number().min(0).max(1).default(1);
