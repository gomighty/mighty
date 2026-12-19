import node from "@gomighty/hono/astro/node";
import { defineConfig } from "astro/config";

export default defineConfig({
  adapter: node(),
  output: "server",
  devToolbar: {
    enabled: false,
  },
});
