import type { Environment } from "../domain/environment.js";
import type { EnvironmentId } from "../domain/ids.js";
import type {
  EnvironmentFilter,
  EnvironmentRepository,
} from "../ports/environment-repository.js";

/** In-memory environment store (default adapter; zero external dependencies). */
export class InMemoryEnvironmentRepository implements EnvironmentRepository {
  private readonly store = new Map<string, Environment>();

  async save(env: Environment): Promise<void> {
    this.store.set(env.id, env);
  }

  async findById(id: EnvironmentId): Promise<Environment | null> {
    return this.store.get(id) ?? null;
  }

  async list(filter: EnvironmentFilter = {}): Promise<readonly Environment[]> {
    let items = [...this.store.values()];
    if (filter.tag) items = items.filter((e) => e.tags.includes(filter.tag as string));
    items.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
    const offset = filter.offset ?? 0;
    const limit = filter.limit ?? items.length;
    return items.slice(offset, offset + limit);
  }
}
