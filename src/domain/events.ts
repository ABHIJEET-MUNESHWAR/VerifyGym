import { newEventId, type AgentId, type EnvironmentId, type EpisodeId, type EventId } from "./ids.js";
import type { EpisodeStatus } from "./episode.js";

/**
 * Domain events. Every state change publishes an event; the read-model
 * projection (leaderboard) is built purely by subscribing to these — the write
 * side never queries the read side (CQRS).
 */
export interface BaseEvent {
  readonly id: EventId;
  readonly at: Date;
}

export interface EnvironmentRegistered extends BaseEvent {
  readonly type: "EnvironmentRegistered";
  readonly environmentId: EnvironmentId;
  readonly name: string;
}

export interface EpisodeStarted extends BaseEvent {
  readonly type: "EpisodeStarted";
  readonly episodeId: EpisodeId;
  readonly environmentId: EnvironmentId;
  readonly agentId: AgentId;
}

export interface EpisodeStepped extends BaseEvent {
  readonly type: "EpisodeStepped";
  readonly episodeId: EpisodeId;
  readonly action: string;
  readonly stepCount: number;
}

export interface EpisodeTransitioned extends BaseEvent {
  readonly type: "EpisodeTransitioned";
  readonly episodeId: EpisodeId;
  readonly from: EpisodeStatus;
  readonly to: EpisodeStatus;
}

export interface EpisodeVerified extends BaseEvent {
  readonly type: "EpisodeVerified";
  readonly episodeId: EpisodeId;
  readonly environmentId: EnvironmentId;
  readonly agentId: AgentId;
  readonly reward: number;
  readonly solved: boolean;
}

export type DomainEvent =
  | EnvironmentRegistered
  | EpisodeStarted
  | EpisodeStepped
  | EpisodeTransitioned
  | EpisodeVerified;

export function event<T extends DomainEvent["type"]>(
  type: T,
  at: Date,
  payload: Omit<Extract<DomainEvent, { type: T }>, "type" | "id" | "at">,
): Extract<DomainEvent, { type: T }> {
  return { type, id: newEventId(), at, ...payload } as Extract<DomainEvent, { type: T }>;
}
