import { rateLimited } from "../domain/errors.js";
import type { Clock } from "../ports/clock.js";

export interface RateLimiterOptions {
  readonly capacity: number; // max tokens (burst)
  readonly refillPerSec: number; // steady-state rate
  readonly clock: Clock;
}

/**
 * Token-bucket rate limiter. Allows short bursts up to `capacity` while
 * bounding the sustained rate — protecting expensive rollout/verify calls and
 * the write path from overload.
 */
export class TokenBucketRateLimiter {
  private tokens: number;
  private lastRefill: number;

  constructor(private readonly opts: RateLimiterOptions) {
    this.tokens = opts.capacity;
    this.lastRefill = opts.clock.now().getTime();
  }

  /** Attempt to take one token; returns whether it was granted. */
  tryAcquire(cost = 1): boolean {
    this.refill();
    if (this.tokens >= cost) {
      this.tokens -= cost;
      return true;
    }
    return false;
  }

  /** Take a token or throw a retryable RATE_LIMITED error. */
  acquireOrThrow(cost = 1): void {
    if (!this.tryAcquire(cost)) throw rateLimited("rate limit exceeded");
  }

  get available(): number {
    this.refill();
    return this.tokens;
  }

  private refill(): void {
    const now = this.opts.clock.now().getTime();
    const elapsedSec = (now - this.lastRefill) / 1000;
    if (elapsedSec <= 0) return;
    this.tokens = Math.min(
      this.opts.capacity,
      this.tokens + elapsedSec * this.opts.refillPerSec,
    );
    this.lastRefill = now;
  }
}
