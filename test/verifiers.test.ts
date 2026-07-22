import { describe, expect, it } from "vitest";
import { evaluateLeaf, deepEqual } from "../src/verifiers/leaf-verifiers.js";
import { VerificationEngine } from "../src/verifiers/verification-engine.js";
import { FixedClock } from "../src/adapters/clock.js";
import { LeafVerifier } from "../src/domain/verifier.js";
import type { EpisodeResult } from "../src/domain/episode.js";

const leaf = (o: Partial<Record<string, unknown>>) =>
  LeafVerifier.parse({ kind: "exact_match", ...o });
const result = (o: Partial<EpisodeResult>): EpisodeResult => ({ answer: "", state: {}, ...o });

describe("leaf verifiers", () => {
  it("exact_match honours trim + case", () => {
    expect(evaluateLeaf(leaf({ expected: "Yes" }), result({ answer: " yes " })).reward).toBe(1);
    expect(
      evaluateLeaf(leaf({ expected: "Yes", caseSensitive: true }), result({ answer: "yes" })).reward,
    ).toBe(0);
  });

  it("numeric_tolerance gives graded credit", () => {
    const spec = LeafVerifier.parse({ kind: "numeric_tolerance", expected: 100, tolerance: 5 });
    expect(evaluateLeaf(spec, result({ answer: "103" })).reward).toBe(1);
    expect(evaluateLeaf(spec, result({ answer: "150" })).reward).toBeCloseTo(1 - 45 / 100);
    expect(evaluateLeaf(spec, result({ answer: "abc" })).reward).toBe(0);
  });

  it("regex matches and rejects invalid patterns", () => {
    const good = LeafVerifier.parse({ kind: "regex", pattern: "^\\d+$" });
    expect(evaluateLeaf(good, result({ answer: "42" })).reward).toBe(1);
    expect(evaluateLeaf(good, result({ answer: "x" })).reward).toBe(0);
    const bad = LeafVerifier.parse({ kind: "regex", pattern: "(" });
    expect(evaluateLeaf(bad, result({ answer: "x" })).reward).toBe(0);
    const none = LeafVerifier.parse({ kind: "regex" });
    expect(evaluateLeaf(none, result({ answer: "x" })).reward).toBe(0);
  });

  it("state_predicate gives partial credit over keys", () => {
    const spec = LeafVerifier.parse({
      kind: "state_predicate",
      field: "state",
      expected: { booked: true, seat: "12A" },
    });
    expect(evaluateLeaf(spec, result({ state: { booked: true, seat: "12A" } })).reward).toBe(1);
    expect(evaluateLeaf(spec, result({ state: { booked: true, seat: "9B" } })).reward).toBe(0.5);
    const empty = LeafVerifier.parse({ kind: "state_predicate", expected: {} });
    expect(evaluateLeaf(empty, result({})).reward).toBe(1);
  });

  it("deepEqual covers nested structures", () => {
    expect(deepEqual({ a: [1, 2] }, { a: [1, 2] })).toBe(true);
    expect(deepEqual([1], [1, 2])).toBe(false);
    expect(deepEqual(null, {})).toBe(false);
    expect(deepEqual({ a: 1 }, { b: 1 })).toBe(false);
    expect(deepEqual(1, "1")).toBe(false);
  });
});

describe("VerificationEngine", () => {
  const engine = new VerificationEngine(new FixedClock());

  it("scores a leaf spec into a report", () => {
    const report = engine.verify(
      { kind: "exact_match", field: "answer", expected: "42", tolerance: 0, caseSensitive: false, trim: true },
      result({ answer: "42" }),
      1,
    );
    expect(report.reward).toBe(1);
    expect(report.solved).toBe(true);
    expect(report.components).toHaveLength(1);
  });

  it("scores a composite spec as a weighted mean", () => {
    const report = engine.verify(
      {
        kind: "composite",
        members: [
          { weight: 1, verifier: LeafVerifier.parse({ kind: "exact_match", expected: "42" }) },
          { weight: 1, verifier: LeafVerifier.parse({ kind: "regex", pattern: "^\\d+$" }) },
        ],
      },
      result({ answer: "42" }),
      0.9,
    );
    expect(report.reward).toBe(1);
    expect(report.components).toHaveLength(2);
  });
});
