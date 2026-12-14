import partytown from "@astrojs/partytown";
import node from "@gomighty/core/node/adapter";
import { defineConfig } from "astro/config";

export default defineConfig({
  adapter: node(),
  devToolbar: {
    enabled: false,
  },
  integrations: [partytown()],
});
