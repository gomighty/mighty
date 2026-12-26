import partytown from "@astrojs/partytown";
import mighty from "@gomighty/core/astro";
import { defineConfig } from "astro/config";

export default defineConfig({
  adapter: mighty(),
  devToolbar: {
    enabled: false,
  },
  integrations: [partytown()],
});
