import type { Episode } from "../domain/episode.js";
import type { AgentId, EnvironmentId, EpisodeId } from "../domain/ids.js";

export interface EpisodeFilter {
  readonly environmentId?: EnvironmentId;
  readonly agentId?: AgentId;
  readonly limit?: number;
  readonly offset?: number;
}

/** Persistence port for the {@link Episode} aggregate. */
export interface EpisodeRepository {
  save(episode: Episode): Promise<void>;
  findById(id: EpisodeId): Promise<Episode | null>;
  list(filter?: EpisodeFilter): Promise<readonly Episode[]>;
}
