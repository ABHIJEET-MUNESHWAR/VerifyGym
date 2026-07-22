import { describe, expect, it } from "vitest";
import {
  asAgentId,
  asEnvironmentId,
  asEpisodeId,
  newEnvironmentId,
  newEpisodeId,
  newEventId,
} from "../src/domain/ids.js";
import { ok, err, isOk, isErr, map, unwrap } from "../src/domain/result.js";
import {
  AppError,
  conflict,
  dependency,
  illegalState,
  notFound,
  rateLimited,
  timeout,
  toAppError,
  validation,
} from "../src/domain/errors.js";
import { canTransition, EpisodeStatus } from "../src/domain/episode.js";
import { aggregateReward, clamp01 } from "../src/domain/reward.js";
import { LeafVerifier, VerifierSpec } from "../src/domain/verifier.js";
import { RegisterEnvironmentInput } from "../src/domain/environment.js";
import { event } from "../src/domain/events.js";

describe("ids", () => {
  it("mints unique prefixed ids", () => {
    const a = newEnvironmentId();
    const b = newEnvironmentId();
    expect(a).not.toBe(b);
    expect(newEpisodeId()).toMatch(/^ep_/);
    expect(newEventId()).toMatch(/^evt_/);
    expect(a).toMatch(/^env_/);
  });
  it("casts raw strings", () => {
    expect(asEnvironmentId("env_x")).toBe("env_x");
    expect(asEpisodeId("ep_x")).toBe("ep_x");
    expect(asAgentId("bob")).toBe("bob");
  });
});

describe("result", () => {
  it("ok/err discriminate", () => {
    const o = ok(1);
    const e = err("bad");
    expect(isOk(o)).toBe(true);
    expect(isErr(e)).toBe(true);
    expect(map(o, (x) => x + 1)).toEqual(ok(2));
    expect(map(e, (x: number) => x + 1)).toBe(e);
    expect(unwrap(o)).toBe(1);
    expect(() => unwrap(e)).toThrow(/Err/);
  });
});

describe("errors", () => {
  it("carries code + retryable and maps", () => {
    expect(validation("x").code).toBe("VALIDATION");
    expect(notFound("x").code).toBe("NOT_FOUND");
    expect(conflict("x").code).toBe("CONFLICT");
    expect(illegalState("x").code).toBe("ILLEGAL_STATE");
    expect(timeout("x").retryable).toBe(true);
    expect(rateLimited("x").retryable).toBe(true);
    expect(dependency("x", new Error("y")).retryable).toBe(true);
    expect(toAppError(new AppError("INTERNAL", "z"))).toBeInstanceOf(AppError);
    expect(toAppError(new Error("plain")).code).toBe("INTERNAL");
    expect(toAppError("string").code).toBe("INTERNAL");
  });
});

describe("episode FSM", () => {
  it("allows only valid transitions", () => {
    expect(canTransition("RUNNING", "TERMINATED")).toBe(true);
    expect(canTransition("RUNNING", "ABORTED")).toBe(true);
    expect(canTransition("TERMINATED", "VERIFIED")).toBe(true);
    expect(canTransition("RUNNING", "VERIFIED")).toBe(false);
    expect(canTransition("VERIFIED", "RUNNING")).toBe(false);
    expect(EpisodeStatus.parse("ABORTED")).toBe("ABORTED");
  });
});

describe("reward aggregate", () => {
  it("computes a weighted mean and solved flag", () => {
    const now = new Date();
    const r = aggregateReward(
      [
        { kind: "a", weight: 1, reward: 1, detail: "" },
        { kind: "b", weight: 3, reward: 0, detail: "" },
      ],
      0.5,
      now,
    );
    expect(r.reward).toBeCloseTo(0.25);
    expect(r.solved).toBe(false);
  });
  it("handles zero weight and clamps NaN", () => {
    const r = aggregateReward([], 0, new Date());
    expect(r.reward).toBe(0);
    expect(r.solved).toBe(true);
    expect(clamp01(NaN)).toBe(0);
    expect(clamp01(2)).toBe(1);
    expect(clamp01(-1)).toBe(0);
  });
});

describe("schemas", () => {
  it("parses leaf and composite verifier specs", () => {
    const leaf = VerifierSpec.parse({ kind: "regex", pattern: "^\\d+$" });
    expect((leaf as { kind: string }).kind).toBe("regex");
    const composite = VerifierSpec.parse({
      kind: "composite",
      members: [{ weight: 2, verifier: { kind: "exact_match", expected: "x" } }],
    });
    expect((composite as { kind: string }).kind).toBe("composite");
    expect(LeafVerifier.parse({ kind: "exact_match" }).field).toBe("answer");
  });
  it("rejects an environment with no actions", () => {
    expect(() =>
      RegisterEnvironmentInput.parse({ name: "abc", prompt: "p", actionSpace: [], verifier: { kind: "exact_match" } }),
    ).toThrow();
  });
  it("builds typed events", () => {
    const e = event("EpisodeStepped", new Date(), {
      episodeId: newEpisodeId(),
      action: "x",
      stepCount: 1,
    });
    expect(e.type).toBe("EpisodeStepped");
    expect(e.id).toMatch(/^evt_/);
  });
});
