import { z } from "zod";

/**
 * Centralized, validated configuration (12-factor). Invalid config fails fast
 * at boot with a clear message rather than surfacing as a runtime error later.
 */
const Env = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().positive().default(4100),
  LOG_LEVEL: z.enum(["fatal", "error", "warn", "info", "debug", "trace"]).default("info"),

  // Resilience knobs for any external agent-policy / executor boundary.
  ROLLOUT_TIMEOUT_MS: z.coerce.number().int().positive().default(10_000),
  ROLLOUT_RETRIES: z.coerce.number().int().nonnegative().default(2),
  CB_FAILURE_THRESHOLD: z.coerce.number().int().positive().default(5),
  CB_RESET_MS: z.coerce.number().int().positive().default(15_000),
  RATE_CAPACITY: z.coerce.number().int().positive().default(100),
  RATE_REFILL_PER_SEC: z.coerce.number().positive().default(20),

  GRAPHQL_MAX_DEPTH: z.coerce.number().int().positive().default(12),
});

export type Config = z.infer<typeof Env>;

export function loadConfig(source: NodeJS.ProcessEnv = process.env): Config {
  const parsed = Env.safeParse(source);
  if (!parsed.success) {
    const issues = parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ");
    throw new Error(`invalid configuration: ${issues}`);
  }
  return parsed.data;
}
