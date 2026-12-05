import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";

export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
      // `server-only` throws outside the react-server condition; tests run plain Node.
      "server-only": fileURLToPath(new URL("./node_modules/server-only/empty.js", import.meta.url)),
    },
  },
  test: {
    // Cap workers + gate concurrent runs machine-wide: parallel agents were swapping the 16 GB Mac.
    globalSetup: ["./vitest.gate.ts"],
    maxWorkers: process.env.CI ? undefined : 2,
    include: ["src/**/*.test.ts"],
    environment: "node",
  },
});
