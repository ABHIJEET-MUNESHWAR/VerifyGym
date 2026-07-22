import { describe, expect, it } from "vitest";
import { execute, parse as gqlParse } from "../src/api/builder.js";
import { schema } from "../src/api/schema.js";
import { makeApp, sampleEnvironment } from "./helpers.js";
import type { GraphQLContext } from "../src/api/builder.js";

async function gql(
  ctx: GraphQLContext,
  source: string,
  variableValues: Record<string, unknown> = {},
) {
  return execute({ schema, document: gqlParse(source), contextValue: ctx, variableValues });
}

describe("GraphQL API integration", () => {
  it("runs the full register → start → step → terminate → verify flow", async () => {
    const app = makeApp();
    const ctx: GraphQLContext = { app, agentId: "a-gql" };

    const registered = await gql(
      ctx,
      `mutation ($input: JSON!) { registerEnvironment(input: $input) { id name maxSteps } }`,
      { input: sampleEnvironment() },
    );
    expect(registered.errors).toBeUndefined();
    const envId = (registered.data as any).registerEnvironment.id as string;

    const started = await gql(
      ctx,
      `mutation ($e: String!) { startEpisode(environmentId: $e, agentId: "alice") { id status } }`,
      { e: envId },
    );
    const epId = (started.data as any).startEpisode.id as string;
    expect((started.data as any).startEpisode.status).toBe("RUNNING");

    await gql(
      ctx,
      `mutation ($id: String!) { stepEpisode(id: $id, action: "think", args: {}, observation: {}) { stepCount } }`,
      { id: epId },
    );
    await gql(
      ctx,
      `mutation ($id: String!, $r: JSON!) { terminateEpisode(id: $id, result: $r) { status } }`,
      { id: epId, r: { answer: "42", state: {} } },
    );
    const verified = await gql(
      ctx,
      `mutation ($id: String!) { verifyEpisode(id: $id) { report { reward solved } episode { status reward } } }`,
      { id: epId },
    );
    expect((verified.data as any).verifyEpisode.report.reward).toBe(1);
    expect((verified.data as any).verifyEpisode.episode.status).toBe("VERIFIED");

    const q = await gql(
      ctx,
      `query ($id: String!) { environment(id: $id) { name } episode(id: "${epId}") { reward } environments { id } gymSummary { episodesVerified solveRate leaderboard { agentId bestReward } } }`,
      { id: envId },
    );
    expect((q.data as any).environment.name).toBe(sampleEnvironment().name);
    expect((q.data as any).gymSummary.episodesVerified).toBe(1);
    expect((q.data as any).gymSummary.leaderboard[0].bestReward).toBe(1);
  });

  it("surfaces domain errors with a stable code", async () => {
    const app = makeApp();
    const ctx: GraphQLContext = { app, agentId: "a1" };
    const res = await gql(ctx, `mutation { verifyEpisode(id: "ep_missing") { report { reward } } }`);
    expect(res.errors?.[0]?.extensions?.["code"]).toBe("NOT_FOUND");
  });

  it("reports health", async () => {
    const app = makeApp();
    const res = await gql({ app, agentId: "a1" }, `query { health }`);
    expect((res.data as any).health).toBe("ok");
  });
});
