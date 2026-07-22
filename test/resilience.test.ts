import { describe, expect, it, vi } from "vitest";
import { withTimeout } from "../src/resilience/timeout.js";
import { withRetry } from "../src/resilience/retry.js";
import { CircuitBreaker } from "../src/resilience/circuit-breaker.js";
import { TokenBucketRateLimiter } from "../src/resilience/rate-limiter.js";
import { FixedClock } from "../src/adapters/clock.js";
import { AppError } from "../src/domain/errors.js";

const noSleep = () => Promise.resolve();

describe("withTimeout", () => {
  it("resolves fast operations", async () => {
    await expect(withTimeout(() => Promise.resolve(42), 50)).resolves.toBe(42);
  });

  it("rejects slow operations with TIMEOUT", async () => {
    const slow = () => new Promise((r) => setTimeout(() => r("late"), 50));
    await expect(withTimeout(slow, 5, "op")).rejects.toMatchObject({ code: "TIMEOUT" });
  });
});

describe("withRetry", () => {
  it("retries retryable failures then succeeds", async () => {
    let n = 0;
    const op = vi.fn(async () => {
      n += 1;
      if (n < 3) throw new AppError("DEPENDENCY", "flaky", { retryable: true });
      return "ok";
    });
    const r = await withRetry(op, { retries: 3, baseDelayMs: 1, maxDelayMs: 2, sleep: noSleep, random: () => 0.5 });
    expect(r).toBe("ok");
    expect(op).toHaveBeenCalledTimes(3);
  });

  it("stops immediately on non-retryable errors", async () => {
    const op = vi.fn(async () => {
      throw new AppError("VALIDATION", "nope");
    });
    await expect(
      withRetry(op, { retries: 5, baseDelayMs: 1, maxDelayMs: 2, sleep: noSleep }),
    ).rejects.toMatchObject({ code: "VALIDATION" });
    expect(op).toHaveBeenCalledTimes(1);
  });

  it("gives up after exhausting retries", async () => {
    const op = vi.fn(async () => {
      throw new AppError("TIMEOUT", "slow", { retryable: true });
    });
    await expect(
      withRetry(op, { retries: 2, baseDelayMs: 1, maxDelayMs: 2, sleep: noSleep, random: () => 0 }),
    ).rejects.toMatchObject({ code: "TIMEOUT" });
    expect(op).toHaveBeenCalledTimes(3);
  });
});

describe("CircuitBreaker", () => {
  it("opens after threshold and fails fast, then half-opens and closes", async () => {
    const clock = new FixedClock();
    const cb = new CircuitBreaker("t", { failureThreshold: 2, resetTimeoutMs: 100, clock });
    const boom = () => Promise.reject(new Error("x"));

    await expect(cb.execute(boom)).rejects.toThrow();
    await expect(cb.execute(boom)).rejects.toThrow();
    expect(cb.currentState).toBe("open");
    await expect(cb.execute(() => Promise.resolve("ok"))).rejects.toMatchObject({
      code: "CIRCUIT_OPEN",
    });

    clock.advance(150);
    await expect(cb.execute(() => Promise.resolve("ok"))).resolves.toBe("ok");
    expect(cb.currentState).toBe("closed");
  });

  it("reopens if the half-open probe fails", async () => {
    const clock = new FixedClock();
    const cb = new CircuitBreaker("t", { failureThreshold: 1, resetTimeoutMs: 10, clock });
    await expect(cb.execute(() => Promise.reject(new Error("x")))).rejects.toThrow();
    expect(cb.currentState).toBe("open");
    clock.advance(20);
    await expect(cb.execute(() => Promise.reject(new Error("y")))).rejects.toThrow("y");
    expect(cb.currentState).toBe("open");
  });
});

describe("TokenBucketRateLimiter", () => {
  it("allows a burst up to capacity then blocks", () => {
    const clock = new FixedClock();
    const rl = new TokenBucketRateLimiter({ capacity: 2, refillPerSec: 1, clock });
    expect(rl.tryAcquire()).toBe(true);
    expect(rl.tryAcquire()).toBe(true);
    expect(rl.tryAcquire()).toBe(false);
  });

  it("refills over time", () => {
    const clock = new FixedClock();
    const rl = new TokenBucketRateLimiter({ capacity: 1, refillPerSec: 10, clock });
    rl.acquireOrThrow();
    expect(() => rl.acquireOrThrow()).toThrow(/rate limit/);
    clock.advance(200);
    expect(rl.available).toBeCloseTo(1);
    expect(rl.tryAcquire()).toBe(true);
  });
});
