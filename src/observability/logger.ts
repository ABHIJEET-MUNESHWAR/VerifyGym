import pino from "pino";

/** Structured logger port (a thin subset of pino we depend on). */
export interface Logger {
  info(obj: object, msg?: string): void;
  warn(obj: object, msg?: string): void;
  error(obj: object, msg?: string): void;
  debug(obj: object, msg?: string): void;
  child(bindings: Record<string, unknown>): Logger;
}

export function createLogger(level: string, pretty: boolean): Logger {
  return pino({
    level,
    ...(pretty
      ? { transport: { target: "pino-pretty", options: { colorize: true } } }
      : {}),
    base: { service: "verifygym" },
    timestamp: pino.stdTimeFunctions.isoTime,
  }) as unknown as Logger;
}

/** No-op logger for tests that don't assert on logs. */
export const nullLogger: Logger = {
  info() {},
  warn() {},
  error() {},
  debug() {},
  child() {
    return nullLogger;
  },
};
