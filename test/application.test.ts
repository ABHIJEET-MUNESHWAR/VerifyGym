import { beforeEach, describe, expect, it } from "vitest";
import { makeApp, sampleEnvironment } from "./helpers.js";
import type { App } from "../src/factory.js";

describe("EnvironmentService", () => {
  let app: App;
  beforeEach(() => {
    app = makeApp();
  });

  it("registers, fetches and lists environments", async () => {
    const env = await app.environments.registerEnvironment(sampleEnvironment());
    expect(env.id).toMatch(/^env_/);
    expect(env.version).toBe(1);
    const fetched = await app.environments.getEnvironment(env.id);
    expect(fetched.name).toBe(env.name);
    const listed = await app.environments.listEnvironments({ tag: "math" });
    expect(listed).toHaveLength(1);
  });

  it("rejects invalid input and unknown ids", async () => {
    await expect(app.environments.registerEnvironment({ name: "x" })).rejects.toMatchObject({
      code: "VALIDATION",
    });
    await expect(app.environments.getEnvironment("nope")).rejects.toMatchObject({
      code: "VALIDATION",
    });
    await expect(app.environments.getEnvironment("env_missing")).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
  });
});

describe("EpisodeService lifecycle", () => {
  let app: App;
  beforeEach(() => {
    app = makeApp();
  });

  async function newEnv(overrides = {}) {
    return app.environments.registerEnvironment({ ...sampleEnvironment(), ...overrides });
  }

  it("runs a full solved episode: start → step → terminate → verify", async () => {
    const env = await newEnv();
    let ep = await app.episodes.startEpisode(env.id, "alice");
    expect(ep.status).toBe("RUNNING");
    ep = await app.episodes.step(ep.id, "think", {}, { note: "hmm" });
    expect(ep.steps).toHaveLength(1);
    ep = await app.episodes.terminate(ep.id, { answer: "42", state: {} });
    expect(ep.status).toBe("TERMINATED");
    const { episode, report } = await app.episodes.verify(ep.id);
    expect(episode.status).toBe("VERIFIED");
    expect(report.reward).toBe(1);
    expect(report.solved).toBe(true);
    expect(episode.reward).toBe(1);
  });

  it("verifies a failing answer to reward 0", async () => {
    const env = await newEnv();
    const start = await app.episodes.startEpisode(env.id, "bob");
    await app.episodes.terminate(start.id, { answer: "0", state: {} });
    const { report } = await app.episodes.verify(start.id);
    expect(report.reward).toBe(0);
    expect(report.solved).toBe(false);
  });

  it("rejects unknown actions and steps after termination", async () => {
    const env = await newEnv();
    const ep = await app.episodes.startEpisode(env.id, "bob");
    await expect(app.episodes.step(ep.id, "fly", {}, {})).rejects.toMatchObject({
      code: "VALIDATION",
    });
    await app.episodes.terminate(ep.id, { answer: "42" });
    await expect(app.episodes.step(ep.id, "think", {}, {})).rejects.toMatchObject({
      code: "ILLEGAL_STATE",
    });
  });

  it("aborts when the step budget is exceeded", async () => {
    const env = await newEnv({ maxSteps: 1 });
    const ep = await app.episodes.startEpisode(env.id, "bob");
    await app.episodes.step(ep.id, "think", {}, {});
    const aborted = await app.episodes.step(ep.id, "think", {}, {});
    expect(aborted.status).toBe("ABORTED");
  });

  it("refuses to verify an episode that is not terminated", async () => {
    const env = await newEnv();
    const ep = await app.episodes.startEpisode(env.id, "bob");
    await expect(app.episodes.verify(ep.id)).rejects.toMatchObject({ code: "ILLEGAL_STATE" });
  });

  it("validates episode ids", async () => {
    await expect(app.episodes.getEpisode("bad")).rejects.toMatchObject({ code: "VALIDATION" });
    await expect(app.episodes.getEpisode("ep_missing")).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
  });
});

describe("LeaderboardProjection", () => {
  it("aggregates verified episodes into a leaderboard", async () => {
    const app = makeApp();
    const env = await app.environments.registerEnvironment(sampleEnvironment());

    for (const [agent, answer] of [
      ["alice", "42"],
      ["alice", "0"],
      ["bob", "42"],
    ] as const) {
      const ep = await app.episodes.startEpisode(env.id, agent);
      await app.episodes.terminate(ep.id, { answer });
      await app.episodes.verify(ep.id);
    }

    const summary = app.leaderboard.summary();
    expect(summary.environments).toBe(1);
    expect(summary.episodesStarted).toBe(3);
    expect(summary.episodesVerified).toBe(3);
    expect(summary.solveRate).toBeCloseTo(2 / 3);
    expect(summary.leaderboard).toHaveLength(2);
    const alice = summary.leaderboard.find((e) => e.agentId === "alice");
    expect(alice?.attempts).toBe(2);
    expect(alice?.solves).toBe(1);
    expect(alice?.bestReward).toBe(1);
    expect(alice?.avgReward).toBeCloseTo(0.5);
  });
});
