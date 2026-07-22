/**
 * Branded id newtypes. A raw `string` cannot be passed where an `EnvironmentId`
 * is expected, so ids of different aggregates never get mixed up at compile time.
 */
declare const brand: unique symbol;
type Brand<T, B> = T & { readonly [brand]: B };

export type EnvironmentId = Brand<string, "EnvironmentId">;
export type EpisodeId = Brand<string, "EpisodeId">;
export type AgentId = Brand<string, "AgentId">;
export type EventId = Brand<string, "EventId">;

export const asEnvironmentId = (raw: string): EnvironmentId => raw as EnvironmentId;
export const asEpisodeId = (raw: string): EpisodeId => raw as EpisodeId;
export const asAgentId = (raw: string): AgentId => raw as AgentId;

const randomSuffix = (): string => Math.random().toString(36).slice(2, 10);

export const newEnvironmentId = (): EnvironmentId =>
  `env_${Date.now().toString(36)}_${randomSuffix()}` as EnvironmentId;
export const newEpisodeId = (): EpisodeId =>
  `ep_${Date.now().toString(36)}_${randomSuffix()}` as EpisodeId;
export const newEventId = (): EventId =>
  `evt_${Date.now().toString(36)}_${randomSuffix()}` as EventId;
