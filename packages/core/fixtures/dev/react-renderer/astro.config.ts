import react from "@astrojs/react";
import mighty from "@gomighty/core/astro";
import { defineConfig } from "astro/config";

export default defineConfig({
  adapter: mighty(),
  output: "server",
  devToolbar: {
    enabled: false,
  },
  integrations: [react()],
});
