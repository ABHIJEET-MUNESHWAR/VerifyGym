import { AppError } from "../domain/errors.js";

export interface RetryOptions {
  readonly retries: number;
  readonly baseDelayMs: number;
  readonly maxDelayMs: number;
  /** Decide whether an error is worth retrying. Defaults to AppError.retryable. */
  readonly isRetryable?: (e: unknown) => boolean;
  /** Injected sleep — overridable in tests for determinism. */
  readonly sleep?: (ms: number) => Promise<void>;
  /** Injected jitter in [0,1) — overridable in tests. */
  readonly random?: () => number;
}

const defaultSleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

function defaultRetryable(e: unknown): boolean {
  return e instanceof AppError ? e.retryable : true;
}

/**
 * Retry with exponential backoff + full jitter. Generic over the operation's
 * return type. Stops immediately on non-retryable errors.
 */
export async function withRetry<T>(op: () => Promise<T>, opts: RetryOptions): Promise<T> {
  const sleep = opts.sleep ?? defaultSleep;
  const random = opts.random ?? Math.random;
  const isRetryable = opts.isRetryable ?? defaultRetryable;

  let attempt = 0;
  // total attempts = retries + 1
  for (;;) {
    try {
      return await op();
    } catch (e) {
      if (attempt >= opts.retries || !isRetryable(e)) throw e;
      const exp = Math.min(opts.maxDelayMs, opts.baseDelayMs * 2 ** attempt);
      const delay = Math.floor(exp * random()); // full jitter in [0, exp)
      await sleep(delay);
      attempt += 1;
    }
  }
}
