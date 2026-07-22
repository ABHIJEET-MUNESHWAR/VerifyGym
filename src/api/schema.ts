import { builder, toGraphQLError, type GraphQLContext } from "./builder.js";
import type { Environment } from "../domain/environment.js";
import type { Episode } from "../domain/episode.js";
import type { RewardReport } from "../domain/reward.js";
import type {
  GymSummary,
  LeaderboardEntry,
} from "../application/leaderboard-projection.js";

/**
 * Code-first GraphQL schema (Pothos). GraphQL is used because this is a
 * client-server app with well over five operations; the code-first builder
 * keeps resolver types checked against the domain at compile time.
 */

// ---- Object types ---------------------------------------------------------

const EnvironmentType = builder.objectRef<Environment>("Environment").implement({
  fields: (t) => ({
    id: t.exposeString("id"),
    name: t.exposeString("name"),
    description: t.exposeString("description"),
    prompt: t.exposeString("prompt"),
    passThreshold: t.exposeFloat("passThreshold"),
    maxSteps: t.exposeInt("maxSteps"),
    version: t.exposeInt("version"),
    tags: t.exposeStringList("tags"),
    actionSpace: t.field({ type: "JSON", resolve: (x) => x.actionSpace }),
    initialObservation: t.field({ type: "JSON", resolve: (x) => x.initialObservation }),
    verifier: t.field({ type: "JSON", resolve: (x) => x.verifier }),
    createdAt: t.field({ type: "DateTime", resolve: (x) => x.createdAt }),
  }),
});

const EpisodeType = builder.objectRef<Episode>("Episode").implement({
  fields: (t) => ({
    id: t.exposeString("id"),
    environmentId: t.exposeString("environmentId"),
    agentId: t.exposeString("agentId"),
    status: t.exposeString("status"),
    reward: t.exposeFloat("reward"),
    solved: t.exposeBoolean("solved"),
    stepCount: t.int({ resolve: (x) => x.steps.length }),
    steps: t.field({ type: "JSON", resolve: (x) => x.steps }),
    result: t.field({ type: "JSON", resolve: (x) => x.result }),
    startedAt: t.field({ type: "DateTime", resolve: (x) => x.startedAt }),
    updatedAt: t.field({ type: "DateTime", resolve: (x) => x.updatedAt }),
  }),
});

const RewardReportType = builder.objectRef<RewardReport>("RewardReport").implement({
  fields: (t) => ({
    reward: t.exposeFloat("reward"),
    solved: t.exposeBoolean("solved"),
    components: t.field({ type: "JSON", resolve: (x) => x.components }),
    verifiedAt: t.field({ type: "DateTime", resolve: (x) => x.verifiedAt }),
  }),
});

interface VerifyResult {
  episode: Episode;
  report: RewardReport;
}
const VerifyResultType = builder.objectRef<VerifyResult>("VerifyResult").implement({
  fields: (t) => ({
    episode: t.field({ type: EpisodeType, resolve: (x) => x.episode }),
    report: t.field({ type: RewardReportType, resolve: (x) => x.report }),
  }),
});

const LeaderboardEntryType = builder
  .objectRef<LeaderboardEntry>("LeaderboardEntry")
  .implement({
    fields: (t) => ({
      agentId: t.exposeString("agentId"),
      environmentId: t.exposeString("environmentId"),
      attempts: t.exposeInt("attempts"),
      solves: t.exposeInt("solves"),
      bestReward: t.exposeFloat("bestReward"),
      avgReward: t.exposeFloat("avgReward"),
    }),
  });

const GymSummaryType = builder.objectRef<GymSummary>("GymSummary").implement({
  fields: (t) => ({
    environments: t.exposeInt("environments"),
    episodesStarted: t.exposeInt("episodesStarted"),
    episodesVerified: t.exposeInt("episodesVerified"),
    solveRate: t.exposeFloat("solveRate"),
    avgReward: t.exposeFloat("avgReward"),
    leaderboard: t.field({ type: [LeaderboardEntryType], resolve: (x) => x.leaderboard }),
  }),
});

// ---- Queries --------------------------------------------------------------

builder.queryType({
  fields: (t) => ({
    health: t.string({ resolve: () => "ok" }),
    environment: t.field({
      type: EnvironmentType,
      nullable: true,
      args: { id: t.arg.string({ required: true }) },
      resolve: (_p, args, ctx: GraphQLContext) =>
        run(() => ctx.app.environments.getEnvironment(args.id)),
    }),
    environments: t.field({
      type: [EnvironmentType],
      args: {
        tag: t.arg.string(),
        limit: t.arg.int(),
        offset: t.arg.int(),
      },
      resolve: (_p, args, ctx: GraphQLContext) =>
        run(() =>
          ctx.app.environments.listEnvironments({
            ...(args.tag ? { tag: args.tag } : {}),
            ...(args.limit != null ? { limit: args.limit } : {}),
            ...(args.offset != null ? { offset: args.offset } : {}),
          }),
        ),
    }),
    episode: t.field({
      type: EpisodeType,
      nullable: true,
      args: { id: t.arg.string({ required: true }) },
      resolve: (_p, args, ctx: GraphQLContext) =>
        run(() => ctx.app.episodes.getEpisode(args.id)),
    }),
    gymSummary: t.field({
      type: GymSummaryType,
      resolve: (_p, _a, ctx: GraphQLContext) => ctx.app.leaderboard.summary(),
    }),
  }),
});

// ---- Mutations ------------------------------------------------------------

builder.mutationType({
  fields: (t) => ({
    registerEnvironment: t.field({
      type: EnvironmentType,
      args: { input: t.arg({ type: "JSON", required: true }) },
      resolve: (_p, args, ctx: GraphQLContext) =>
        run(() => ctx.app.environments.registerEnvironment(args.input)),
    }),
    startEpisode: t.field({
      type: EpisodeType,
      args: {
        environmentId: t.arg.string({ required: true }),
        agentId: t.arg.string(),
      },
      resolve: (_p, args, ctx: GraphQLContext) =>
        run(() =>
          ctx.app.episodes.startEpisode(args.environmentId, args.agentId ?? ctx.agentId),
        ),
    }),
    stepEpisode: t.field({
      type: EpisodeType,
      args: {
        id: t.arg.string({ required: true }),
        action: t.arg.string({ required: true }),
        args: t.arg({ type: "JSON" }),
        observation: t.arg({ type: "JSON" }),
      },
      resolve: (_p, a, ctx: GraphQLContext) =>
        run(() => ctx.app.episodes.step(a.id, a.action, a.args ?? {}, a.observation ?? {})),
    }),
    terminateEpisode: t.field({
      type: EpisodeType,
      args: {
        id: t.arg.string({ required: true }),
        result: t.arg({ type: "JSON", required: true }),
      },
      resolve: (_p, args, ctx: GraphQLContext) =>
        run(() => ctx.app.episodes.terminate(args.id, args.result)),
    }),
    verifyEpisode: t.field({
      type: VerifyResultType,
      args: { id: t.arg.string({ required: true }) },
      resolve: (_p, args, ctx: GraphQLContext) =>
        run(() => ctx.app.episodes.verify(args.id)),
    }),
  }),
});

export const schema = builder.toSchema();

// ---- helpers --------------------------------------------------------------

async function run<T>(op: () => Promise<T>): Promise<T> {
  try {
    return await op();
  } catch (e) {
    throw toGraphQLError(e);
  }
}
