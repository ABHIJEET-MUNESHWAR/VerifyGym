import { timeout as timeoutErr } from "../domain/errors.js";

/**
 * Race a promise against a deadline. Generic over the resolved type so it
 * composes with any async operation. On expiry, rejects with a retryable
 * TIMEOUT AppError.
 */
export async function withTimeout<T>(
  op: () => Promise<T>,
  ms: number,
  label = "operation",
): Promise<T> {
  let handle: ReturnType<typeof setTimeout> | undefined;
  const timer = new Promise<never>((_, reject) => {
    handle = setTimeout(() => reject(timeoutErr(`${label} timed out after ${ms}ms`)), ms);
  });
  try {
    return await Promise.race([op(), timer]);
  } finally {
    if (handle) clearTimeout(handle);
  }
}
