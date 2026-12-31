import mighty from "@gomighty/laravel/astro";
import { defineConfig } from "astro/config";

export default defineConfig({
  output: "server",
  adapter: mighty(),
  integrations: [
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
