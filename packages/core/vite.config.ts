import path from "node:path";

import { defineConfig } from "vite-plus";

export default defineConfig({
  pack: {
    entry: {
      index: "src/index.ts",
      "cloudflare/client": "src/cloudflare/client.ts",
      cloudflare: "src/cloudflare/renderer.ts",
      "context/index": "src/context/index.ts",
      "context/read": "src/context/read.ts",
      "node/adapter": "src/node/adapter.ts",
      "cloudflare/integration/index": "src/cloudflare/integration/index.ts",
    },
    format: "esm",
    platform: "node",
    dts: true,
    clean: true,
    exports: { devExports: true },
    deps: { neverBundle: [/^(cloudflare:|virtual:)/] },
  },
  test: {
    include: ["tests/**/*.test.ts"],
    alias: {
      "@tests/": `${path.resolve(import.meta.dirname, "tests")}/`,
    },
    testTimeout: 30000,
  },
});
