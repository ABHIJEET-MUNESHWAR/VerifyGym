/**
 * Typed application errors. A single `AppError` carries a machine-readable
 * `code` (mapped to GraphQL/HTTP semantics) and a `retryable` flag consumed by
 * the resilience layer. Libraries return these; the composition root maps them.
 */
export type ErrorCode =
  | "VALIDATION"
  | "NOT_FOUND"
  | "CONFLICT"
  | "ILLEGAL_STATE"
  | "TIMEOUT"
  | "CIRCUIT_OPEN"
  | "RATE_LIMITED"
  | "DEPENDENCY"
  | "INTERNAL";

export class AppError extends Error {
  readonly code: ErrorCode;
  readonly retryable: boolean;

  constructor(code: ErrorCode, message: string, opts?: { retryable?: boolean; cause?: unknown }) {
    super(message, opts?.cause !== undefined ? { cause: opts.cause } : undefined);
    this.name = "AppError";
    this.code = code;
    this.retryable = opts?.retryable ?? false;
  }
}

export const validation = (msg: string): AppError => new AppError("VALIDATION", msg);
export const notFound = (msg: string): AppError => new AppError("NOT_FOUND", msg);
export const conflict = (msg: string): AppError => new AppError("CONFLICT", msg);
export const illegalState = (msg: string): AppError => new AppError("ILLEGAL_STATE", msg);
export const timeout = (msg: string): AppError => new AppError("TIMEOUT", msg, { retryable: true });
export const circuitOpen = (msg: string): AppError =>
  new AppError("CIRCUIT_OPEN", msg, { retryable: true });
export const rateLimited = (msg: string): AppError =>
  new AppError("RATE_LIMITED", msg, { retryable: true });
export const dependency = (msg: string, cause?: unknown): AppError =>
  new AppError("DEPENDENCY", msg, { retryable: true, cause });

export function toAppError(e: unknown): AppError {
  if (e instanceof AppError) return e;
  if (e instanceof Error) return new AppError("INTERNAL", e.message, { cause: e });
  return new AppError("INTERNAL", String(e));
}
