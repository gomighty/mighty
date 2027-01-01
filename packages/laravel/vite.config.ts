import { configDefaults, defineConfig } from "vite-plus";

export default defineConfig({
  test: { exclude: [...configDefaults.exclude, "tests/app/vendor/**"] },
  pack: {
    entry: { index: "src/index.ts", astro: "src/astro.ts", artisan: "src/artisan.ts" },
    format: "esm",
    platform: "node",
    dts: true,
    clean: true,
  },
});
