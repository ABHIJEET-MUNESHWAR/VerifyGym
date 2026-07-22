import { describe, expect, it } from "vitest";
import { loadConfig } from "../src/config.js";

describe("loadConfig", () => {
  it("applies defaults", () => {
    const cfg = loadConfig({});
    expect(cfg.PORT).toBe(4100);
    expect(cfg.NODE_ENV).toBe("development");
    expect(cfg.GRAPHQL_MAX_DEPTH).toBe(12);
  });

  it("coerces and overrides from the environment", () => {
    const cfg = loadConfig({ PORT: "5000", LOG_LEVEL: "debug", RATE_CAPACITY: "10" });
    expect(cfg.PORT).toBe(5000);
    expect(cfg.LOG_LEVEL).toBe("debug");
    expect(cfg.RATE_CAPACITY).toBe(10);
  });

  it("fails fast on invalid values", () => {
    expect(() => loadConfig({ PORT: "-1" })).toThrow(/invalid configuration/);
    expect(() => loadConfig({ LOG_LEVEL: "loud" })).toThrow(/invalid configuration/);
  });
});
