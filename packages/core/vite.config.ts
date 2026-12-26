import path from "node:path";

import { defineConfig } from "vite-plus";

export default defineConfig({
  pack: {
    entry: {
      index: "src/index.ts",
      astro: "src/astro.ts",
      context: "src/context.ts",
    },
    format: "esm",
    platform: "node",
    dts: true,
    clean: true,
    exports: { devExports: true },
  },
  test: {
    include: ["tests/**/*.test.ts"],
    alias: {
      "@tests/": `${path.resolve(import.meta.dirname, "tests")}/`,
    },
    testTimeout: 30000,
  },
});
