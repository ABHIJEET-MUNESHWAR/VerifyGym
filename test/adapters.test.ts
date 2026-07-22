import { describe, expect, it } from "vitest";
import { InMemoryEnvironmentRepository } from "../src/adapters/in-memory-environment-repository.js";
import { InMemoryEpisodeRepository } from "../src/adapters/in-memory-episode-repository.js";
import { InMemoryEventBus } from "../src/adapters/in-memory-event-bus.js";
import { FixedClock, SystemClock } from "../src/adapters/clock.js";
import { ScriptedAgentPolicy } from "../src/adapters/scripted-agent-policy.js";
import { nullLogger } from "../src/observability/logger.js";
import { asEnvironmentId, asEpisodeId, asAgentId, newEventId } from "../src/domain/ids.js";
import type { Environment } from "../src/domain/environment.js";
import type { Episode } from "../src/domain/episode.js";

const env = (id: string, tag: string): Environment => ({
  id: asEnvironmentId(id),
  name: id,
  description: "",
  prompt: "p",
  actionSpace: [{ name: "a", description: "d", argsSchema: {} }],
  initialObservation: { expectedAnswer: "42" },
  verifier: { kind: "exact_match", field: "answer", expected: "42", tolerance: 0, caseSensitive: false, trim: true },
  passThreshold: 1,
  maxSteps: 10,
  tags: [tag],
  version: 1,
  createdAt: new Date(1000 + id.length),
});

const episode = (id: string, envId: string, agent: string): Episode => ({
  id: asEpisodeId(id),
  environmentId: asEnvironmentId(envId),
  agentId: asAgentId(agent),
  status: "RUNNING",
  steps: [],
  result: { answer: "", state: {} },
  reward: 0,
  solved: false,
  startedAt: new Date(id.length),
  updatedAt: new Date(id.length),
});

describe("InMemoryEnvironmentRepository", () => {
  it("saves, finds, filters and paginates", async () => {
    const repo = new InMemoryEnvironmentRepository();
    await repo.save(env("env_a", "x"));
    await repo.save(env("env_bb", "y"));
    expect(await repo.findById(asEnvironmentId("env_a"))).not.toBeNull();
    expect(await repo.findById(asEnvironmentId("env_z"))).toBeNull();
    expect(await repo.list({ tag: "y" })).toHaveLength(1);
    expect(await repo.list({ limit: 1 })).toHaveLength(1);
  });
});

describe("InMemoryEpisodeRepository", () => {
  it("filters by environment and agent", async () => {
    const repo = new InMemoryEpisodeRepository();
    await repo.save(episode("ep_a", "env_1", "alice"));
    await repo.save(episode("ep_bb", "env_1", "bob"));
    await repo.save(episode("ep_ccc", "env_2", "alice"));
    expect(await repo.list({ environmentId: asEnvironmentId("env_1") })).toHaveLength(2);
    expect(await repo.list({ agentId: asAgentId("alice") })).toHaveLength(2);
    expect(await repo.findById(asEpisodeId("ep_a"))).not.toBeNull();
  });
});

describe("InMemoryEventBus", () => {
  it("delivers to subscribers and isolates failures", async () => {
    const bus = new InMemoryEventBus(nullLogger);
    const seen: string[] = [];
    bus.subscribe(() => {
      throw new Error("boom");
    });
    bus.subscribe((e) => {
      seen.push(e.type);
    });
    await bus.publish({
      type: "EnvironmentRegistered",
      id: newEventId(),
      at: new Date(),
      environmentId: asEnvironmentId("env_x"),
      name: "n",
    });
    expect(seen).toEqual(["EnvironmentRegistered"]);
  });
});

describe("clocks", () => {
  it("SystemClock returns now; FixedClock advances deterministically", () => {
    expect(new SystemClock().now()).toBeInstanceOf(Date);
    const c = new FixedClock(new Date("2026-01-01T00:00:00Z"));
    c.advance(1000);
    expect(c.now().toISOString()).toBe("2026-01-01T00:00:01.000Z");
    c.set(new Date("2027-01-01T00:00:00Z"));
    expect(c.now().getUTCFullYear()).toBe(2027);
  });
});

describe("ScriptedAgentPolicy", () => {
  it("walks the action space then submits the expected answer", async () => {
    const policy = new ScriptedAgentPolicy();
    const e = env("env_p", "x");
    const first = await policy.act(e, []);
    expect(first).toMatchObject({ action: "a", done: false });
    const done = await policy.act(e, [{ action: "a", args: {}, observation: {}, reward: 0 }]);
    expect(done).toMatchObject({ action: "submit", done: true, answer: "42" });
  });
});
