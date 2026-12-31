import react from "@astrojs/react";
import mighty from "@gomighty/laravel/astro";
import { defineConfig } from "astro/config";

export default defineConfig({
  output: "server",
  adapter: mighty(),
  base: process.env.TEST_BASE ?? "/",
  build: { assets: process.env.TEST_ASSETS ?? "_astro" },
  devToolbar: { enabled: false },
  integrations: [
    react(),
    {
      name: "shared-script",
      hooks: {
        "astro:config:setup": ({ injectScript }) => {
          injectScript("head-inline", "document.documentElement.dataset.card = 'ready';");
        },
      },
    },
  ],
});
