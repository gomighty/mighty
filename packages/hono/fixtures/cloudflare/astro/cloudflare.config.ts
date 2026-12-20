import { defineConfig } from "cf/config";

export default defineConfig({
  worker: {
    name: "mighty-pages-test",
    compatibilityDate: "2026-12-01",
    entrypoint: "@gomighty/hono/renderer",
    assets: { htmlHandling: "none" },
  },
});
