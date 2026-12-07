import path from "node:path";

import { defaultServerConditions } from "vite";
import { defineConfig } from "vite-plus";

export default defineConfig({
  pack: {
    entry: {
      index: "src/index.ts",
      server: "src/server.ts",
      shared: "src/shared.ts",
      cli: "src/cli/index.ts",
    },
    format: "esm",
    platform: "node",
    dts: true,
    clean: true,
  },
  ssr: {
    resolve: {
      conditions: ["source", ...defaultServerConditions],
    },
  },
  test: {
    include: ["tests/**/*.test.ts"],
    alias: {
      "@/": `${path.resolve(import.meta.dirname, "src")}/`,
    },
    testTimeout: 30000,
  },
});
