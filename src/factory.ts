import { loadConfig, type Config } from "./config.js";
import { createLogger, type Logger } from "./observability/logger.js";
import { Metrics } from "./observability/metrics.js";
import { SystemClock } from "./adapters/clock.js";
import { InMemoryEventBus } from "./adapters/in-memory-event-bus.js";
import { InMemoryEnvironmentRepository } from "./adapters/in-memory-environment-repository.js";
import { InMemoryEpisodeRepository } from "./adapters/in-memory-episode-repository.js";
import { VerificationEngine } from "./verifiers/verification-engine.js";
import { EnvironmentService } from "./application/environment-service.js";
import { EpisodeService } from "./application/episode-service.js";
import { LeaderboardProjection } from "./application/leaderboard-projection.js";
import type { Clock } from "./ports/clock.js";
import type { EventBus } from "./ports/event-bus.js";

/** The fully-wired application graph handed to the API layer. */
export interface App {
  readonly config: Config;
  readonly logger: Logger;
  readonly metrics: Metrics;
  readonly environments: EnvironmentService;
  readonly episodes: EpisodeService;
  readonly leaderboard: LeaderboardProjection;
  shutdown(): Promise<void>;
}

export interface BuildOptions {
  readonly config?: Config;
  readonly logger?: Logger;
  readonly clock?: Clock;
  readonly bus?: EventBus;
}

/**
 * Composition root. All dependency wiring happens here; every other module
 * depends only on ports/interfaces. Swapping adapters (e.g. Postgres, Kafka,
 * a model-backed agent policy) is a change confined to this function.
 */
export function buildApp(opts: BuildOptions = {}): App {
  const config = opts.config ?? loadConfig();
  const logger = opts.logger ?? createLogger(config.LOG_LEVEL, config.NODE_ENV !== "production");
  const metrics = new Metrics();
  const clock = opts.clock ?? new SystemClock();
  const bus = opts.bus ?? new InMemoryEventBus(logger);

  const envRepo = new InMemoryEnvironmentRepository();
  const epRepo = new InMemoryEpisodeRepository();
  const verifier = new VerificationEngine(clock);

  const environments = new EnvironmentService(envRepo, bus, clock, logger);
  const episodes = new EpisodeService(
    epRepo,
    environments,
    verifier,
    bus,
    clock,
    metrics,
    logger,
  );
  const leaderboard = new LeaderboardProjection(bus);

  return {
    config,
    logger,
    metrics,
    environments,
    episodes,
    leaderboard,
    async shutdown() {
      logger.info({}, "app shutdown complete");
    },
  };
}
