import path from "node:path";

import { defineConfig } from "vite-plus";

export default defineConfig({
  pack: {
    entry: {
      index: "src/index.ts",
      "context/index": "src/context/index.ts",
      "build/index": "src/build/index.ts",
    },
    format: "esm",
    platform: "node",
    dts: true,
    clean: true,
    copy: [{ from: "src/build/server-entrypoint.mjs", to: "dist/build" }],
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
