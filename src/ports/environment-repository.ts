import type { Environment } from "../domain/environment.js";
import type { EnvironmentId } from "../domain/ids.js";

export interface EnvironmentFilter {
  readonly tag?: string;
  readonly limit?: number;
  readonly offset?: number;
}

/** Persistence port for the {@link Environment} aggregate. */
export interface EnvironmentRepository {
  save(env: Environment): Promise<void>;
  findById(id: EnvironmentId): Promise<Environment | null>;
  list(filter?: EnvironmentFilter): Promise<readonly Environment[]>;
}
