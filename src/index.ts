import { buildApp } from "./factory.js";
import { createHttpServer } from "./api/server.js";
import { loadConfig } from "./config.js";

/**
 * Composition + boot. Builds the app, starts the HTTP server, and wires
 * graceful shutdown on SIGTERM/SIGINT.
 */
async function main(): Promise<void> {
  const config = loadConfig();
  const app = buildApp({ config });
  const server = createHttpServer(app);

  server.listen(config.PORT, () => {
    app.logger.info({ port: config.PORT }, "verifygym listening");
  });

  const shutdown = async (signal: string): Promise<void> => {
    app.logger.info({ signal }, "shutting down");
    server.close();
    await app.shutdown();
    process.exit(0);
  };
  process.on("SIGTERM", () => void shutdown("SIGTERM"));
  process.on("SIGINT", () => void shutdown("SIGINT"));
}

main().catch((e) => {
  console.error("fatal:", e);
  process.exit(1);
});
