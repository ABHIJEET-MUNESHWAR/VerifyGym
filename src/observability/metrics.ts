import {
  Counter,
  Gauge,
  Histogram,
  Registry,
  collectDefaultMetrics,
} from "prom-client";

/**
 * Prometheus metrics registry (RED method + gym KPIs). A single registry is
 * created per process and exposed at /metrics. All metric names are prefixed
 * `verifygym_`.
 */
export class Metrics {
  readonly registry = new Registry();

  readonly httpRequests: Counter<string>;
  readonly httpDuration: Histogram<string>;
  readonly episodesStarted: Counter<string>;
  readonly episodesVerified: Counter<string>;
  readonly rewardDuration: Histogram<string>;
  readonly rewardValue: Histogram<string>;
  readonly circuitState: Gauge<string>;

  constructor() {
    collectDefaultMetrics({ register: this.registry, prefix: "verifygym_" });

    this.httpRequests = new Counter({
      name: "verifygym_http_requests_total",
      help: "Total HTTP/GraphQL requests",
      labelNames: ["operation", "status"],
      registers: [this.registry],
    });
    this.httpDuration = new Histogram({
      name: "verifygym_http_request_duration_seconds",
      help: "Request duration in seconds",
      labelNames: ["operation"],
      buckets: [0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5],
      registers: [this.registry],
    });
    this.episodesStarted = new Counter({
      name: "verifygym_episodes_started_total",
      help: "Episodes started",
      labelNames: ["environment"],
      registers: [this.registry],
    });
    this.episodesVerified = new Counter({
      name: "verifygym_episodes_verified_total",
      help: "Episodes verified",
      labelNames: ["solved"],
      registers: [this.registry],
    });
    this.rewardDuration = new Histogram({
      name: "verifygym_reward_duration_seconds",
      help: "Verification duration in seconds",
      buckets: [0.0005, 0.001, 0.005, 0.01, 0.05, 0.1],
      registers: [this.registry],
    });
    this.rewardValue = new Histogram({
      name: "verifygym_reward_value",
      help: "Distribution of verified reward values",
      buckets: [0, 0.25, 0.5, 0.75, 0.9, 1],
      registers: [this.registry],
    });
    this.circuitState = new Gauge({
      name: "verifygym_circuit_state",
      help: "Circuit breaker state (0 closed, 0.5 half_open, 1 open)",
      labelNames: ["name"],
      registers: [this.registry],
    });
  }

  async expose(): Promise<string> {
    return this.registry.metrics();
  }
}
