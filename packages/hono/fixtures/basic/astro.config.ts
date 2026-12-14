import node from "@gomighty/hono/astro/node";
import { defineConfig } from "astro/config";

export default defineConfig({
  adapter: node(),
  devToolbar: {
    enabled: false,
  },
});
