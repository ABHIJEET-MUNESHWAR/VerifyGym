import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    // pnpm can hoist multiple graphql copies; the schema (Pothos) and the test
    // executor must share ONE graphql instance.
    dedupe: ["graphql"],
  },
  test: {
    globals: true,
    environment: "node",
    server: {
      deps: {
        // Load graphql + Pothos through the same (inlined) module pipeline so
        // `isSchema` instanceOf checks succeed across src and test.
        inline: [/graphql/, /@pothos/, /graphql-yoga/],
      },
    },
    coverage: {
      provider: "v8",
      reporter: ["text", "html", "clover", "json"],
      include: ["src/**/*.ts"],
      exclude: [
        "src/**/*.test.ts",
        "src/index.ts",
        "src/cli.ts",
        "src/ports/**",
        "src/api/server.ts",
      ],
      thresholds: {
        statements: 85,
        branches: 85,
        functions: 85,
        lines: 85,
      },
    },
  },
});
