import SchemaBuilder from "@pothos/core";
import type { App } from "../factory.js";
import { AppError } from "../domain/errors.js";

// Re-export the graphql runtime so tests execute against the SAME graphql
// instance Pothos used to build the schema (avoids pnpm dual-realm errors).
export { execute, parse } from "graphql";

/** GraphQL execution context carries the wired application + per-request identity. */
export interface GraphQLContext {
  app: App;
  agentId: string;
}

export const builder = new SchemaBuilder<{
  Context: GraphQLContext;
  Scalars: {
    JSON: { Input: unknown; Output: unknown };
    DateTime: { Input: Date; Output: Date };
  };
}>({});

builder.scalarType("JSON", {
  serialize: (v) => v,
  parseValue: (v) => v,
});
builder.scalarType("DateTime", {
  serialize: (v) => (v instanceof Date ? v.toISOString() : String(v)),
  parseValue: (v) => new Date(String(v)),
});

/** Map domain AppErrors to stable GraphQL error extensions. */
export function toGraphQLError(e: unknown): Error {
  if (e instanceof AppError) {
    const err = new Error(e.message) as Error & { extensions?: Record<string, unknown> };
    err.extensions = { code: e.code, retryable: e.retryable };
    return err;
  }
  return e instanceof Error ? e : new Error(String(e));
}
