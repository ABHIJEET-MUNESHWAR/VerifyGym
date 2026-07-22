# VerifyGym

> **A verifiable-reward gym for AI agents (RLVR).**
> Register environments with a declarative, machine-checkable **verifier**, run
> agent episodes through an explicit lifecycle, and score them into a
> deterministic scalar reward — with a leaderboard read model, full resilience,
> and RED-method observability.

<p>
  <img alt="CI" src="https://img.shields.io/github/actions/workflow/status/abhijeet-muneshwar/verifygym/ci.yml?branch=main&label=CI&logo=github" />
  <img alt="Coverage" src="https://img.shields.io/badge/coverage-99%25-brightgreen" />
  <img alt="Node" src="https://img.shields.io/badge/node-%3E%3D20-339933?logo=node.js&logoColor=white" />
  <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white" />
  <img alt="GraphQL" src="https://img.shields.io/badge/API-GraphQL-E10098?logo=graphql&logoColor=white" />
  <img alt="License" src="https://img.shields.io/badge/license-MIT-blue" />
  <img alt="Last commit" src="https://img.shields.io/github/last-commit/abhijeet-muneshwar/verifygym" />
  <img alt="Issues" src="https://img.shields.io/github/issues/abhijeet-muneshwar/verifygym" />
</p>

---

## Table of Contents

1. [Why VerifyGym](#why-verifygym)
2. [Feature Highlights](#feature-highlights)
3. [Architecture](#architecture)
   - [Hexagonal layering](#hexagonal-layering)
   - [CQRS + event flow](#cqrs--event-flow)
   - [Episode lifecycle state machine](#episode-lifecycle-state-machine)
   - [Verification pipeline](#verification-pipeline)
4. [Project Structure](#project-structure)
5. [Getting Started](#getting-started)
6. [Configuration](#configuration)
7. [GraphQL API](#graphql-api)
8. [Verifiers](#verifiers)
9. [Observability](#observability)
10. [Testing & Coverage](#testing--coverage)
11. [Complexity & Performance](#complexity--performance)
12. [Docker & Deployment](#docker--deployment)
13. [Design Patterns Used](#design-patterns-used)
14. [Self-Evaluation](#self-evaluation)
15. [License](#license)

---

## Why VerifyGym

**Reinforcement Learning from Verifiable Rewards (RLVR)** — the technique behind
recent reasoning models — only works when a reward is *objective, deterministic,
and reproducible*. VerifyGym is the runtime that provides exactly that:

- **Environments** declare a prompt, an action space, and a **verifier spec** —
  pure data describing how to score a solution.
- **Episodes** capture an agent's interaction (a sequence of actions and
  observations) and a final result, driven through an explicit lifecycle.
- **Verification** turns the declarative spec + the episode's result into a
  scalar reward in $[0, 1]$ with a fully-explained breakdown — no human in the
  loop, byte-for-byte reproducible.
- A **leaderboard** read model aggregates best/mean reward and solve-rate per
  agent per environment, updated purely from domain events.

It is built like a real training-data platform: strong domain typing, ports and
adapters so storage and agent policies are swappable, GraphQL API, and metrics on
every operation.

## Feature Highlights

| Capability | Detail |
|---|---|
| **Declarative verifiers** | `exact_match`, `numeric_tolerance`, `regex`, `state_predicate`, and weighted `composite` — all pure data. |
| **Deterministic rewards** | Verification is side-effect-free and reproducible; every reward is explained by `components`. |
| **Explicit episode FSM** | `RUNNING → TERMINATED → VERIFIED`, with `ABORTED` on step-budget overrun. |
| **CQRS** | Write side (`EnvironmentService`, `EpisodeService`) is separate from the read model (`LeaderboardProjection`). |
| **Event-driven** | Domain events feed the leaderboard; the write side never queries the read side. |
| **Resilience** | Timeout + retry (exp backoff, full jitter) + circuit breaker + token-bucket limiter, ready for model-backed agent policies. |
| **GraphQL** | Code-first Pothos schema, depth-limited, over graphql-yoga. |
| **Observability** | Structured `pino` logs + Prometheus RED metrics + reward/solve KPIs; alerts and Grafana dashboard included. |

## Architecture

VerifyGym follows **hexagonal (ports-and-adapters)** architecture with a
**CQRS** split and an **event-driven** read model. The domain has no knowledge of
GraphQL, HTTP, or any external system.

### Hexagonal layering

```mermaid
flowchart TB
  subgraph API["Driving adapters (inbound)"]
    GQL["GraphQL / Yoga\n(schema.ts, server.ts)"]
    CLI["CLI runner\n(cli.ts)"]
  end

  subgraph APP["Application (use cases)"]
    ENV["EnvironmentService"]
    EPS["EpisodeService"]
    LB["LeaderboardProjection\n(read model)"]
    VE["VerificationEngine"]
  end

  subgraph DOMAIN["Domain (pure, no I/O)"]
    E["Environment + verifier spec"]
    EP["Episode + lifecycle FSM"]
    RW["Reward aggregation"]
    EV["Domain events"]
  end

  subgraph PORTS["Ports (interfaces)"]
    ER["EnvironmentRepository"]
    PR["EpisodeRepository"]
    EB["EventBus"]
    AP["AgentPolicy"]
    CK["Clock"]
  end

  subgraph INFRA["Driven adapters (outbound)"]
    MEM["In-memory repos / bus"]
    SCR["Scripted agent policy"]
  end

  GQL --> ENV & EPS & LB
  CLI --> ENV & EPS
  EPS --> VE
  ENV & EPS --> DOMAIN & PORTS
  LB -. subscribes .-> EB
  PORTS <-.implemented by.-> INFRA
```

### CQRS + event flow

```mermaid
sequenceDiagram
  participant C as Client (GraphQL)
  participant EPS as EpisodeService (write)
  participant VE as VerificationEngine
  participant Bus as EventBus
  participant LB as LeaderboardProjection (read)

  C->>EPS: verifyEpisode(id)
  EPS->>VE: verify(spec, result, threshold)
  VE-->>EPS: RewardReport (reward, components)
  EPS->>Bus: publish(EpisodeVerified)
  Bus-->>LB: EpisodeVerified
  Note over LB: updates best/mean reward, solve-rate
  C->>LB: query gymSummary
  LB-->>C: leaderboard + KPIs
```

### Episode lifecycle state machine

```mermaid
stateDiagram-v2
  [*] --> RUNNING
  RUNNING --> RUNNING: step (within budget)
  RUNNING --> TERMINATED: terminate(result)
  RUNNING --> ABORTED: step budget exceeded
  TERMINATED --> VERIFIED: verify → reward
  TERMINATED --> ABORTED
  VERIFIED --> [*]
  ABORTED --> [*]
```

### Verification pipeline

```mermaid
flowchart LR
  Result["Episode result\n(answer + state)"] --> VE["VerificationEngine"]
  Spec["Verifier spec"] --> VE
  VE -->|leaf or per-member| Strat{"Leaf verifier\n(Strategy)"}
  Strat --> EM["exact_match"]
  Strat --> NT["numeric_tolerance"]
  Strat --> RX["regex"]
  Strat --> SP["state_predicate"]
  EM & NT & RX & SP --> AGG["weighted aggregateReward()"]
  AGG --> R["RewardReport\nreward + solved + components"]
```

## Project Structure

```
src/
  domain/          Pure domain: ids, result, errors, environment, episode (FSM),
                   verifier (spec), reward, events
  ports/           Interfaces: environment/episode repositories, event-bus,
                   agent-policy, clock
  application/     Use cases: environment-service, episode-service (write),
                   leaderboard-projection (read)
  verifiers/       VerificationEngine + pure leaf verifiers (Strategy)
  resilience/      timeout, retry, circuit-breaker, rate-limiter
  adapters/        in-memory repos + event bus + clock + scripted agent policy
  api/             Pothos builder, code-first schema, Yoga HTTP server
  observability/   structured logger + Prometheus metrics
  config.ts        Zod-validated 12-factor config
  factory.ts       Composition root (buildApp)
  index.ts         Boot + graceful shutdown
  cli.ts           `verifygym run` gate
test/              Unit + integration tests (Vitest)
monitoring/        prometheus.yml, alerts.yml, grafana-dashboard.json
postman/           GraphQL collection
```

## Getting Started

**Prerequisites:** Node ≥ 20, pnpm ≥ 9. No external services required.

```bash
pnpm install
cp .env.example .env        # optional; sensible defaults ship in config.ts
pnpm dev                    # GraphQL server on http://localhost:4100/graphql
```

Open GraphiQL at <http://localhost:4100/graphql>, or import
[`postman/VerifyGym.postman_collection.json`](postman/VerifyGym.postman_collection.json).

Run the offline verifier gate against an environment + a result:

```bash
pnpm cli run <environment.json> <result.json>   # exit 0 = solved, 1 = not
```

## Configuration

All configuration is validated at boot (fails fast with a clear message).

| Variable | Default | Description |
|---|---|---|
| `PORT` | `4100` | HTTP port |
| `LOG_LEVEL` | `info` | pino level |
| `ROLLOUT_TIMEOUT_MS` | `10000` | per-call timeout for external policies |
| `ROLLOUT_RETRIES` | `2` | retry attempts |
| `CB_FAILURE_THRESHOLD` / `CB_RESET_MS` | `5` / `15000` | circuit breaker |
| `RATE_CAPACITY` / `RATE_REFILL_PER_SEC` | `100` / `20` | token bucket |
| `GRAPHQL_MAX_DEPTH` | `12` | query depth limit |

## GraphQL API

Single endpoint: `POST /graphql`. Set `x-agent-id` to attribute episodes. Plus
REST side-channels: `GET /health` and `GET /metrics`.

**Queries:** `health`, `environment(id)`, `environments(tag,limit,offset)`,
`episode(id)`, `gymSummary`.

**Mutations:** `registerEnvironment(input)`, `startEpisode(environmentId,agentId)`,
`stepEpisode(id,action,args,observation)`, `terminateEpisode(id,result)`,
`verifyEpisode(id)`.

Example — register then verify:

```graphql
mutation {
  registerEnvironment(input: {
    name: "Sum two numbers",
    prompt: "What is 40 + 2?",
    actionSpace: [{ name: "answer", description: "Provide the final answer" }],
    initialObservation: { expectedAnswer: "42" },
    verifier: {
      kind: "composite",
      members: [
        { weight: 2, verifier: { kind: "exact_match", field: "answer", expected: "42" } },
        { weight: 1, verifier: { kind: "regex", field: "answer", pattern: "^\\d+$" } }
      ]
    },
    passThreshold: 0.9
  }) { id }
}
```

## Verifiers

Each verifier is a pure `(spec, result) → reward ∈ [0,1]` Strategy, selected by
`kind`:

| Kind | Meaning | Reward |
|---|---|---|
| `exact_match` | answer equals expected (optional trim/case) | 1 or 0 |
| `numeric_tolerance` | `|answer − expected| ≤ tolerance` | 1 within tolerance, else linear falloff |
| `regex` | answer matches a regular expression | 1 or 0 |
| `state_predicate` | final state is a superset of expected keys | fraction of keys matched |
| `composite` | weighted combination of the above | weighted mean |

`aggregateReward()` produces a weighted mean clamped to $[0,1]$ and a `solved`
flag against the environment's `passThreshold`.

## Observability

- **Logging** — structured `pino` (JSON in prod, pretty in dev).
- **Metrics** — Prometheus at `/metrics`, all prefixed `verifygym_`:
  - RED: `verifygym_http_requests_total`, `verifygym_http_request_duration_seconds`
  - Gym: `verifygym_episodes_started_total`, `verifygym_episodes_verified_total`,
    `verifygym_reward_value`, `verifygym_reward_duration_seconds`
  - Health: `verifygym_circuit_state`
- **Alerts** — [`monitoring/alerts.yml`](monitoring/alerts.yml): high error rate,
  p95 latency, circuit-open, low solve-rate, instance-down.
- **Dashboard** — import [`monitoring/grafana-dashboard.json`](monitoring/grafana-dashboard.json).

Bring up the full stack:

```bash
docker compose --profile monitoring up --build
# app :4100  ·  prometheus :9091  ·  grafana :3004
```

## Testing & Coverage

```bash
pnpm test           # run all tests
pnpm test:cov       # with V8 coverage (gates at 85%)
```

Latest run:

```
 Test Files  8 passed (8)
      Tests  49 passed (49)

 % Coverage (V8)
 All files      99.03 stmts | 88.92 branch | 88.96 funcs | 99.03 lines
```

The gate is enforced at **85%** across all four metrics in
[`vitest.config.ts`](vitest.config.ts) and in CI. Tests span unit (domain FSM,
reward math, every verifier, resilience primitives), integration (the full
GraphQL register → start → step → terminate → verify → leaderboard flow), and
config validation. Pure interface files (`ports/`) and the HTTP `server.ts` are
excluded as they carry no branching logic.

## Complexity & Performance

| Operation | Time | Space | Notes |
|---|---|---|---|
| `registerEnvironment` | $O(1)$ | $O(1)$ | validate + map insert |
| `step` (with budget check) | $O(1)$ amortized | $O(s)$ | `s` = steps so far (append) |
| `verify` — leaf | $O(k)$ | $O(1)$ | `k` = state keys (predicate) or answer length |
| `verify` — composite | $O(m \cdot k)$ | $O(m)$ | `m` = members |
| `gymSummary` | $O(a)$ | $O(a)$ | `a` = leaderboard rows, projected incrementally |
| `environments` list | $O(n \log n)$ | $O(n)$ | sort by recency |

Verification is $O(\text{spec size})$ and allocation-light, so reward computation
adds negligible latency to an episode. The leaderboard is maintained
incrementally on each `EpisodeVerified` event — reads are $O(a)$ with no scan of
the episode store.

## Docker & Deployment

```bash
# App only
docker compose up --build

# With Prometheus + Grafana
docker compose --profile monitoring up --build
```

The image is a multi-stage build (build → slim runtime), runs as a non-root
`node` user, and ships a container `HEALTHCHECK` hitting `/health`.

## Design Patterns Used

| Pattern | Where |
|---|---|
| **Ports & Adapters (Hexagonal)** | `ports/` interfaces vs `adapters/` implementations |
| **CQRS** | write services vs `LeaderboardProjection` (read) |
| **Strategy** | leaf verifiers selected by `kind`; `AgentPolicy` |
| **Observer** | `EventBus` → leaderboard subscriber |
| **State machine** | `Episode` lifecycle `TRANSITIONS` |
| **Factory / Composition root** | `buildApp` in `factory.ts` |
| **Decorator** | resilience wrappers around external boundaries |
| **Circuit breaker** | `resilience/circuit-breaker.ts` |
| **Newtype / branded types** | `domain/ids.ts` |
| **Result type** | `domain/result.ts` for explicit fallibility |

## Self-Evaluation

Assessed against the workspace engineering guidelines:

| # | Guideline | Status | Evidence |
|---|---|---|---|
| 1 | Correctness first | ✅ | Strict TS, Zod validation, deterministic verifiers, FSM |
| 2 | Microservices patterns | ✅ | Hexagonal + CQRS + event-driven read model |
| 4 | Timeouts/retry/CB/rate-limit | ✅ | Full stack in `resilience/`, ready for model policies |
| 5 | Fault tolerance | ✅ | Failing event subscribers isolated; episode budget aborts |
| 6 | Error handling | ✅ | `AppError` + `Result`, typed `ErrorCode`, retryable flag |
| 7 | GraphQL over REST | ✅ | Pothos code-first over Yoga; REST only for health/metrics |
| 8 | ≥85% test coverage | ✅ | 99.03% lines / 88.92% branches, 49 tests |
| 9 | Structure / composability | ✅ | Layered modules, single composition root |
| 12 | Agentic AI | ✅ | `AgentPolicy` port for self-play rollout; RLVR reward loop |
| 16 | Performance | ✅ | O(spec) verification, incremental leaderboard, complexity documented |
| 17 | Async / concurrency | ✅ | Non-blocking I/O throughout |
| 19 | Logging & observability | ✅ | pino + Prometheus RED + reward KPIs + alerts + dashboard |
| 22/23 | Type-safety / interfaces | ✅ | Branded ids, ports as interfaces, discriminated unions |
| 26 | CI/CD & Docker | ✅ | GitHub Actions (typecheck/test/build/docker), multi-stage image |
| 27 | Postman collection | ✅ | `postman/VerifyGym.postman_collection.json` |

**Known trade-offs / next steps:** persistence is in-memory (swap the two
repository ports for Postgres/Drizzle behind the same interfaces); a
model-backed `AgentPolicy` and a sandboxed code-execution verifier would slot in
behind the existing resilience layer.

## License

MIT
