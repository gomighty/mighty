import react from "@astrojs/react";
import node from "@gomighty/core/node/adapter";
import { defineConfig } from "astro/config";

export default defineConfig({
  adapter: node(),
  output: "server",
  devToolbar: {
    enabled: false,
  },
  integrations: [react()],
});
