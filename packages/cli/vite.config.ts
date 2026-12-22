import { defineConfig } from "vite-plus";

export default defineConfig({
  pack: {
    entry: { mighty: "src/mighty.ts", worker: "src/worker.ts", serve: "src/serve.ts" },
    platform: "node",
    format: "esm",
    clean: true,
    deps: { neverBundle: [/^@gomighty\/core/] },
  },
  test: { include: ["tests/**/*.test.ts"] },
});
