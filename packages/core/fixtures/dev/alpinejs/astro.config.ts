import alpinejs from "@astrojs/alpinejs";
import { defineConfig } from "astro/config";

export default defineConfig({
  output: "server",
  devToolbar: {
    enabled: false,
  },
  integrations: [alpinejs()],
});
