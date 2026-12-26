import mighty from "@gomighty/hono/astro";
import { defineConfig } from "astro/config";

export default defineConfig({
  adapter: mighty(),
  output: "server",
  devToolbar: {
    enabled: false,
  },
});
