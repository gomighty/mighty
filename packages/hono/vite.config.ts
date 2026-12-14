import path from "node:path";

import { defineConfig } from "vite-plus";

export default defineConfig({
  pack: {
    entry: {
      node: "src/node/index.ts",
      cloudflare: "src/cloudflare.ts",
      "astro/node": "src/astro/node.ts",
      "astro/cloudflare": "src/astro/cloudflare.ts",
      shared: "src/shared.ts",
      renderer: "src/renderer.ts",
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
