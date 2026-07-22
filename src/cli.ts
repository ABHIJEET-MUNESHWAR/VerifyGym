import { readFileSync } from "node:fs";
import { buildApp } from "./factory.js";
import { toAppError } from "./domain/errors.js";
import type { Config } from "./config.js";

/**
 * Minimal CLI for CI gating: `verifygym run <environment.json> <result.json>`
 * registers an environment, starts an episode, submits the given result,
 * verifies it, prints the JSON reward report and exits 0 (solved) or 1 (not).
 */
async function main(argv: string[]): Promise<number> {
  const [cmd, ...rest] = argv;
  const app = buildApp({ config: cliConfig() });

  if (cmd === "run") {
    const [envPath, resultPath] = rest;
    if (!envPath || !resultPath) {
      console.error("usage: verifygym run <environment.json> <result.json>");
      return 2;
    }
    const envInput = JSON.parse(readFileSync(envPath, "utf8"));
    const result = JSON.parse(readFileSync(resultPath, "utf8"));

    const env = await app.environments.registerEnvironment(envInput);
    const episode = await app.episodes.startEpisode(env.id, "cli");
    await app.episodes.terminate(episode.id, result);
    const { report } = await app.episodes.verify(episode.id);

    console.log(JSON.stringify(report, null, 2));
    return report.solved ? 0 : 1;
  }

  console.error("commands: run");
  return 2;
}

function cliConfig(): Config {
  return {
    NODE_ENV: "development",
    PORT: 4100,
    LOG_LEVEL: "warn",
    ROLLOUT_TIMEOUT_MS: 10_000,
    ROLLOUT_RETRIES: 2,
    CB_FAILURE_THRESHOLD: 5,
    CB_RESET_MS: 15_000,
    RATE_CAPACITY: 100,
    RATE_REFILL_PER_SEC: 20,
    GRAPHQL_MAX_DEPTH: 12,
  };
}

main(process.argv.slice(2))
  .then((code) => process.exit(code))
  .catch((e) => {
    console.error("error:", toAppError(e).message);
    process.exit(1);
  });
