import cloudflare from "@astrojs/cloudflare";
import mighty from "@gomighty/hono/astro/cloudflare";
import { defineConfig } from "astro/config";

export default defineConfig({
  output: "server",
  base: "/app/",
  adapter: cloudflare({ remoteBindings: false }),
  integrations: [mighty()],
  session: false,
  devToolbar: { enabled: false },
  build: {
    serverEntry: "nested/main.mjs",
    assetsPrefix: { html: "https://cdn.example.com", fallback: "/app" },
    format: "file",
    assets: "static",
    inlineStylesheets: "never",
  },
  vite: { build: { assetsInlineLimit: 0 }, server: { ws: { timeout: 15_000 } } },
});
