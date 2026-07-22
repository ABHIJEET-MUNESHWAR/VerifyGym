import { createYoga } from "graphql-yoga";
import { GraphQLError } from "graphql";
import { createServer, type Server } from "node:http";
import { schema } from "./schema.js";
import type { GraphQLContext } from "./builder.js";
import type { App } from "../factory.js";

/**
 * HTTP surface. GraphQL is served at /graphql; Prometheus scrapes /metrics and
 * liveness probes hit /health. A RED-method plugin records request rate,
 * errors and duration for every GraphQL operation.
 */
export function createHttpServer(app: App): Server {
  const yoga = createYoga<Record<string, never>, GraphQLContext>({
    schema,
    graphqlEndpoint: "/graphql",
    context: ({ request }): GraphQLContext => ({
      app,
      agentId: request.headers.get("x-agent-id") ?? "anonymous",
    }),
    plugins: [redPlugin(app), depthLimitPlugin(app.config.GRAPHQL_MAX_DEPTH)],
    maskedErrors: false,
  });

  return createServer(async (req, res) => {
    if (req.url === "/health" || req.url === "/healthz") {
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify({ status: "ok" }));
      return;
    }
    if (req.url === "/metrics") {
      const body = await app.metrics.expose();
      res.writeHead(200, { "content-type": app.metrics.registry.contentType });
      res.end(body);
      return;
    }
    void yoga(req, res);
  });
}

/** RED-method instrumentation as a Yoga plugin. */
function redPlugin(app: App) {
  return {
    onExecute() {
      const stop = app.metrics.httpDuration.startTimer({ operation: "graphql" });
      return {
        onExecuteDone({ result }: { result: unknown }) {
          stop();
          const hasErrors =
            typeof result === "object" && result !== null && "errors" in result;
          app.metrics.httpRequests.inc({
            operation: "graphql",
            status: hasErrors ? "error" : "ok",
          });
        },
      };
    },
  };
}

/** Reject overly-deep queries (DoS guard) — a simple AST depth check. */
function depthLimitPlugin(maxDepth: number) {
  return {
    onValidate({ addValidationRule }: any) {
      addValidationRule((context: any) => {
        let depth = 0;
        let max = 0;
        return {
          Field: {
            enter() {
              depth += 1;
              max = Math.max(max, depth);
            },
            leave() {
              depth -= 1;
              if (max > maxDepth) {
                context.reportError(
                  new GraphQLError(`query exceeds max depth of ${maxDepth}`),
                );
              }
            },
          },
        };
      });
    },
  };
}
