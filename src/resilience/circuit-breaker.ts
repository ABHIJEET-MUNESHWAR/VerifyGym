import { circuitOpen } from "../domain/errors.js";
import type { Clock } from "../ports/clock.js";

export type CircuitState = "closed" | "open" | "half_open";

export interface CircuitBreakerOptions {
  readonly failureThreshold: number; // consecutive failures before opening
  readonly resetTimeoutMs: number; // cool-off before a half-open probe
  readonly clock: Clock;
}

/**
 * A classic three-state circuit breaker (State pattern). Wraps any async
 * operation and fails fast with a retryable CIRCUIT_OPEN error while the
 * dependency is unhealthy, protecting the system from cascading failure.
 */
export class CircuitBreaker {
  private state: CircuitState = "closed";
  private consecutiveFailures = 0;
  private openedAt = 0;

  constructor(
    private readonly name: string,
    private readonly opts: CircuitBreakerOptions,
  ) {}

  get currentState(): CircuitState {
    return this.state;
  }

  async execute<T>(op: () => Promise<T>): Promise<T> {
    if (this.state === "open") {
      const elapsed = this.opts.clock.now().getTime() - this.openedAt;
      if (elapsed < this.opts.resetTimeoutMs) {
        throw circuitOpen(`circuit '${this.name}' is open`);
      }
      this.state = "half_open";
    }

    try {
      const result = await op();
      this.onSuccess();
      return result;
    } catch (e) {
      this.onFailure();
      throw e;
    }
  }

  private onSuccess(): void {
    this.consecutiveFailures = 0;
    this.state = "closed";
  }

  private onFailure(): void {
    this.consecutiveFailures += 1;
    if (
      this.state === "half_open" ||
      this.consecutiveFailures >= this.opts.failureThreshold
    ) {
      this.state = "open";
      this.openedAt = this.opts.clock.now().getTime();
    }
  }
}
