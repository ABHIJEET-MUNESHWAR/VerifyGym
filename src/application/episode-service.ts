import { asAgentId, newEpisodeId } from "../domain/ids.js";
import type { EpisodeId } from "../domain/ids.js";
import {
  EpisodeResult,
  Step,
  canTransition,
  type Episode,
  type EpisodeStatus,
} from "../domain/episode.js";
import type { RewardReport } from "../domain/reward.js";
import { event } from "../domain/events.js";
import { conflict, illegalState, notFound, toAppError, validation } from "../domain/errors.js";
import type { EpisodeRepository } from "../ports/episode-repository.js";
import type { EventBus } from "../ports/event-bus.js";
import type { Clock } from "../ports/clock.js";
import type { EnvironmentService } from "./environment-service.js";
import type { VerificationEngine } from "../verifiers/verification-engine.js";
import type { Metrics } from "../observability/metrics.js";
import type { Logger } from "../observability/logger.js";

/**
 * EpisodeService — write side for running an agent episode against an
 * environment and turning it into a verifiable reward. Enforces the episode
 * finite-state machine and the per-environment step budget.
 */
export class EpisodeService {
  constructor(
    private readonly repo: EpisodeRepository,
    private readonly environments: EnvironmentService,
    private readonly verifier: VerificationEngine,
    private readonly bus: EventBus,
    private readonly clock: Clock,
    private readonly metrics: Metrics,
    private readonly logger: Logger,
  ) {}

  async startEpisode(rawEnvId: string, rawAgentId: string): Promise<Episode> {
    const env = await this.environments.getEnvironment(rawEnvId);
    const agentId = asAgentId(rawAgentId || "anonymous");
    const now = this.clock.now();
    const episode: Episode = {
      id: newEpisodeId(),
      environmentId: env.id,
      agentId,
      status: "RUNNING",
      steps: [],
      result: { answer: "", state: {} },
      reward: 0,
      solved: false,
      startedAt: now,
      updatedAt: now,
    };
    await this.repo.save(episode);
    this.metrics.episodesStarted.inc({ environment: env.name });
    await this.emit(
      event("EpisodeStarted", now, {
        episodeId: episode.id,
        environmentId: env.id,
        agentId,
      }),
    );
    return episode;
  }

  async step(
    rawEpisodeId: string,
    action: string,
    rawArgs: unknown,
    rawObservation: unknown,
  ): Promise<Episode> {
    const episode = await this.load(rawEpisodeId);
    if (episode.status !== "RUNNING") {
      throw illegalState(`cannot step an episode in status ${episode.status}`);
    }
    const env = await this.environments.getEnvironment(episode.environmentId);
    const allowed = new Set([...env.actionSpace.map((a) => a.name), "submit"]);
    if (!allowed.has(action)) throw validation(`action '${action}' not in action space`);

    const step = Step.parse({
      action,
      args: (rawArgs as Record<string, unknown>) ?? {},
      observation: (rawObservation as Record<string, unknown>) ?? {},
    });
    const steps = [...episode.steps, step];
    const now = this.clock.now();

    // Enforce the step budget: exceeding it aborts the episode.
    if (steps.length > env.maxSteps) {
      return this.applyStatus(episode, "ABORTED", { steps, updatedAt: now });
    }

    const updated: Episode = { ...episode, steps, updatedAt: now };
    await this.repo.save(updated);
    await this.emit(
      event("EpisodeStepped", now, {
        episodeId: episode.id,
        action,
        stepCount: steps.length,
      }),
    );
    return updated;
  }

  async terminate(rawEpisodeId: string, rawResult: unknown): Promise<Episode> {
    const episode = await this.load(rawEpisodeId);
    const result = EpisodeResult.parse(rawResult ?? {});
    return this.applyStatus(episode, "TERMINATED", { result, updatedAt: this.clock.now() });
  }

  /** Run the deterministic verifier and attach the scalar reward. */
  async verify(rawEpisodeId: string): Promise<{ episode: Episode; report: RewardReport }> {
    const episode = await this.load(rawEpisodeId);
    if (episode.status !== "TERMINATED") {
      throw illegalState(`episode must be TERMINATED to verify (is ${episode.status})`);
    }
    const env = await this.environments.getEnvironment(episode.environmentId);

    const end = this.metrics.rewardDuration.startTimer();
    const report = this.verifier.verify(env.verifier, episode.result, env.passThreshold);
    end();
    this.metrics.rewardValue.observe(report.reward);
    this.metrics.episodesVerified.inc({ solved: String(report.solved) });

    const verified = await this.applyStatus(episode, "VERIFIED", {
      reward: report.reward,
      solved: report.solved,
      updatedAt: report.verifiedAt,
    });
    await this.emit(
      event("EpisodeVerified", report.verifiedAt, {
        episodeId: episode.id,
        environmentId: env.id,
        agentId: episode.agentId,
        reward: report.reward,
        solved: report.solved,
      }),
    );
    return { episode: verified, report };
  }

  async getEpisode(rawId: string): Promise<Episode> {
    return this.load(rawId);
  }

  // ---- internals ----------------------------------------------------------

  private async applyStatus(
    episode: Episode,
    to: EpisodeStatus,
    patch: Partial<Episode>,
  ): Promise<Episode> {
    if (episode.status === to) throw conflict(`episode already ${to}`);
    if (!canTransition(episode.status, to)) {
      throw illegalState(`illegal transition ${episode.status} -> ${to}`);
    }
    const from = episode.status;
    const updated: Episode = { ...episode, ...patch, status: to };
    await this.repo.save(updated);
    await this.emit(
      event("EpisodeTransitioned", updated.updatedAt, {
        episodeId: episode.id,
        from,
        to,
      }),
    );
    return updated;
  }

  private async load(rawId: string): Promise<Episode> {
    const id = this.parseId(rawId);
    const episode = await this.repo.findById(id);
    if (!episode) throw notFound(`episode ${rawId} not found`);
    return episode;
  }

  private parseId(raw: string): EpisodeId {
    if (!/^ep_/.test(raw)) throw validation(`invalid episode id: ${raw}`);
    return raw as EpisodeId;
  }

  private async emit(evt: Parameters<EventBus["publish"]>[0]): Promise<void> {
    try {
      await this.bus.publish(evt);
    } catch (e) {
      this.logger.error({ err: toAppError(e), event: evt.type }, "event publish failed");
    }
  }
}
