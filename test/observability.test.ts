import { describe, expect, it } from "vitest";
import { createLogger, nullLogger } from "../src/observability/logger.js";
import { Metrics } from "../src/observability/metrics.js";

describe("logger", () => {
  it("nullLogger is a no-op and self-childing", () => {
    expect(() => {
      nullLogger.info({});
      nullLogger.warn({}, "m");
      nullLogger.error({ err: 1 });
      nullLogger.debug({});
    }).not.toThrow();
    expect(nullLogger.child({ a: 1 })).toBe(nullLogger);
  });

  it("createLogger produces a working structured logger", () => {
    const log = createLogger("info", false);
    expect(() => log.info({ k: "v" }, "hello")).not.toThrow();
    expect(() => log.child({ requestId: "r1" }).debug({})).not.toThrow();
  });
});

describe("metrics", () => {
  it("exposes a Prometheus text exposition with verifygym_ metrics", async () => {
    const m = new Metrics();
    m.episodesStarted.inc({ environment: "env" });
    m.episodesVerified.inc({ solved: "true" });
    m.rewardValue.observe(0.75);
    m.circuitState.set({ name: "rollout" }, 1);
    const body = await m.expose();
    expect(body).toContain("verifygym_episodes_started_total");
    expect(body).toContain("verifygym_episodes_verified_total");
    expect(body).toContain("verifygym_reward_value");
    expect(body).toContain("verifygym_circuit_state");
  });
});
