import { buildApp, type App } from "../src/factory.js";
import { FixedClock } from "../src/adapters/clock.js";
import { nullLogger } from "../src/observability/logger.js";
import type { Config } from "../src/config.js";

export function testConfig(overrides: Partial<Config> = {}): Config {
  return {
    NODE_ENV: "test",
    PORT: 4100,
    LOG_LEVEL: "warn",
    ROLLOUT_TIMEOUT_MS: 10_000,
    ROLLOUT_RETRIES: 2,
    CB_FAILURE_THRESHOLD: 5,
    CB_RESET_MS: 15_000,
    RATE_CAPACITY: 100,
    RATE_REFILL_PER_SEC: 20,
    GRAPHQL_MAX_DEPTH: 12,
    ...overrides,
  };
}

export function makeApp(): App {
  return buildApp({ config: testConfig(), logger: nullLogger, clock: new FixedClock() });
}

/** A simple environment whose verifier expects the exact answer "42". */
export function sampleEnvironment() {
  return {
    name: "Answer the ultimate question",
    description: "Return the number 42.",
    prompt: "What is the answer to life, the universe, and everything?",
    actionSpace: [
      { name: "think", description: "Reason about the question" },
      { name: "answer", description: "Provide the final answer" },
    ],
    initialObservation: { expectedAnswer: "42" },
    verifier: { kind: "exact_match", field: "answer", expected: "42" },
    passThreshold: 1,
    maxSteps: 5,
    tags: ["math"],
  };
}
