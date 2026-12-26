import path from "node:path";

import { defineConfig } from "vite-plus";

export default defineConfig({
  pack: {
    entry: {
      index: "src/index.ts",
      astro: "src/astro.ts",
      shared: "src/shared.ts",
    },
    format: "esm",
    platform: "node",
    dts: true,
    clean: true,
  },
  test: {
    include: ["tests/**/*.test.ts"],
    alias: {
      "@/": `${path.resolve(import.meta.dirname, "src")}/`,
    },
    testTimeout: 30000,
  },
});
