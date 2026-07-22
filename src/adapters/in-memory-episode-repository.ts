import type { Episode } from "../domain/episode.js";
import type { EpisodeId } from "../domain/ids.js";
import type { EpisodeFilter, EpisodeRepository } from "../ports/episode-repository.js";

/** In-memory episode store (default adapter; zero external dependencies). */
export class InMemoryEpisodeRepository implements EpisodeRepository {
  private readonly store = new Map<string, Episode>();

  async save(episode: Episode): Promise<void> {
    this.store.set(episode.id, episode);
  }

  async findById(id: EpisodeId): Promise<Episode | null> {
    return this.store.get(id) ?? null;
  }

  async list(filter: EpisodeFilter = {}): Promise<readonly Episode[]> {
    let items = [...this.store.values()];
    if (filter.environmentId) {
      items = items.filter((e) => e.environmentId === filter.environmentId);
    }
    if (filter.agentId) items = items.filter((e) => e.agentId === filter.agentId);
    items.sort((a, b) => b.startedAt.getTime() - a.startedAt.getTime());
    const offset = filter.offset ?? 0;
    const limit = filter.limit ?? items.length;
    return items.slice(offset, offset + limit);
  }
}
