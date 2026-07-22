import { z } from "zod";
import { newEnvironmentId } from "../domain/ids.js";
import type { EnvironmentId } from "../domain/ids.js";
import { RegisterEnvironmentInput, type Environment } from "../domain/environment.js";
import { event } from "../domain/events.js";
import { notFound, toAppError, validation } from "../domain/errors.js";
import type {
  EnvironmentFilter,
  EnvironmentRepository,
} from "../ports/environment-repository.js";
import type { EventBus } from "../ports/event-bus.js";
import type { Clock } from "../ports/clock.js";
import type { Logger } from "../observability/logger.js";

/**
 * EnvironmentService — write side for the environment aggregate. Validates the
 * declarative environment (including its verifier spec) at the boundary, then
 * persists and announces it.
 */
export class EnvironmentService {
  constructor(
    private readonly repo: EnvironmentRepository,
    private readonly bus: EventBus,
    private readonly clock: Clock,
    private readonly logger: Logger,
  ) {}

  async registerEnvironment(rawInput: unknown): Promise<Environment> {
    const input = parse(RegisterEnvironmentInput, rawInput);
    const now = this.clock.now();
    const env: Environment = {
      id: newEnvironmentId(),
      name: input.name,
      description: input.description,
      prompt: input.prompt,
      actionSpace: input.actionSpace,
      initialObservation: input.initialObservation,
      verifier: input.verifier,
      passThreshold: input.passThreshold,
      maxSteps: input.maxSteps,
      tags: input.tags,
      version: 1,
      createdAt: now,
    };
    await this.repo.save(env);
    await this.emit(event("EnvironmentRegistered", now, { environmentId: env.id, name: env.name }));
    this.logger.info({ environmentId: env.id, name: env.name }, "environment registered");
    return env;
  }

  async getEnvironment(rawId: string): Promise<Environment> {
    const env = await this.repo.findById(this.parseId(rawId));
    if (!env) throw notFound(`environment ${rawId} not found`);
    return env;
  }

  listEnvironments(filter?: EnvironmentFilter): Promise<readonly Environment[]> {
    return this.repo.list(filter);
  }

  private parseId(raw: string): EnvironmentId {
    if (!/^env_/.test(raw)) throw validation(`invalid environment id: ${raw}`);
    return raw as EnvironmentId;
  }

  private async emit(evt: Parameters<EventBus["publish"]>[0]): Promise<void> {
    try {
      await this.bus.publish(evt);
    } catch (e) {
      this.logger.error({ err: toAppError(e), event: evt.type }, "event publish failed");
    }
  }
}

function parse<S extends z.ZodTypeAny>(schema: S, raw: unknown): z.infer<S> {
  const r = schema.safeParse(raw);
  if (!r.success) {
    throw validation(r.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; "));
  }
  return r.data;
}
