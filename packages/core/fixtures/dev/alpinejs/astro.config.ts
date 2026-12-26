import alpinejs from "@astrojs/alpinejs";
import mighty from "@gomighty/core/astro";
import { defineConfig } from "astro/config";

export default defineConfig({
  adapter: mighty(),
  output: "server",
  devToolbar: {
    enabled: false,
  },
  integrations: [alpinejs()],
});
