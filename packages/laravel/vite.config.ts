import { defineConfig } from "vite-plus";

export default defineConfig({
  pack: {
    entry: { index: "src/index.ts", astro: "src/astro.ts", artisan: "src/artisan.ts" },
    format: "esm",
    platform: "node",
    dts: true,
    clean: true,
  },
});
