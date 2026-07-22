import type { LeafVerifier } from "../domain/verifier.js";
import type { EpisodeResult } from "../domain/episode.js";
import { clamp01 } from "../domain/reward.js";

/**
 * Pure leaf verifiers. Each maps (spec, episode result) to a reward in [0, 1]
 * with a human-readable detail. They are deterministic and side-effect free,
 * which is exactly what "verifiable reward" requires.
 */
export interface LeafOutcome {
  readonly reward: number;
  readonly detail: string;
}

export function evaluateLeaf(spec: LeafVerifier, result: EpisodeResult): LeafOutcome {
  switch (spec.kind) {
    case "exact_match":
      return exactMatch(spec, result);
    case "numeric_tolerance":
      return numericTolerance(spec, result);
    case "regex":
      return regexMatch(spec, result);
    case "state_predicate":
      return statePredicate(spec, result);
  }
}

function readAnswer(spec: LeafVerifier, result: EpisodeResult): string {
  const raw = spec.field === "answer" ? result.answer : JSON.stringify(result.state);
  return spec.trim ? raw.trim() : raw;
}

function normalize(s: string, caseSensitive: boolean): string {
  return caseSensitive ? s : s.toLowerCase();
}

function exactMatch(spec: LeafVerifier, result: EpisodeResult): LeafOutcome {
  const expected = spec.trim ? String(spec.expected ?? "").trim() : String(spec.expected ?? "");
  const actual = readAnswer(spec, result);
  const match =
    normalize(actual, spec.caseSensitive) === normalize(expected, spec.caseSensitive);
  return { reward: match ? 1 : 0, detail: match ? "exact match" : `expected "${expected}"` };
}

function numericTolerance(spec: LeafVerifier, result: EpisodeResult): LeafOutcome {
  const expected = Number(spec.expected);
  const actual = Number(readAnswer(spec, result));
  if (Number.isNaN(actual) || Number.isNaN(expected)) {
    return { reward: 0, detail: "non-numeric answer" };
  }
  const diff = Math.abs(actual - expected);
  if (diff <= spec.tolerance) return { reward: 1, detail: "within tolerance" };
  // Linear falloff over the magnitude of the expected value (or 1 if ~0).
  const scale = Math.max(Math.abs(expected), 1);
  const reward = clamp01(1 - (diff - spec.tolerance) / scale);
  return { reward, detail: `off by ${diff.toFixed(4)}` };
}

function regexMatch(spec: LeafVerifier, result: EpisodeResult): LeafOutcome {
  if (!spec.pattern) return { reward: 0, detail: "no pattern configured" };
  let re: RegExp;
  try {
    re = new RegExp(spec.pattern, spec.caseSensitive ? "" : "i");
  } catch {
    return { reward: 0, detail: "invalid regex" };
  }
  const actual = readAnswer(spec, result);
  const match = re.test(actual);
  return { reward: match ? 1 : 0, detail: match ? "regex matched" : "no match" };
}

function statePredicate(spec: LeafVerifier, result: EpisodeResult): LeafOutcome {
  const expected = (spec.expected ?? {}) as Record<string, unknown>;
  const keys = Object.keys(expected);
  if (keys.length === 0) return { reward: 1, detail: "no constraints" };
  const state = result.state;
  const matched = keys.filter((k) => deepEqual(state[k], expected[k])).length;
  const reward = matched / keys.length;
  return { reward, detail: `${matched}/${keys.length} state keys matched` };
}

/** Structural deep equality for JSON-like values. */
export function deepEqual(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (typeof a !== typeof b) return false;
  if (a === null || b === null) return a === b;
  if (Array.isArray(a) && Array.isArray(b)) {
    return a.length === b.length && a.every((x, i) => deepEqual(x, b[i]));
  }
  if (typeof a === "object" && typeof b === "object") {
    const ak = Object.keys(a as object);
    const bk = Object.keys(b as object);
    if (ak.length !== bk.length) return false;
    return ak.every((k) =>
      deepEqual((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k]),
    );
  }
  return false;
}
