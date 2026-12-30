import mighty from "@gomighty/core/astro";
import { defineConfig } from "astro/config";

export default defineConfig({
  base: "/app/",
  srcDir: "./app",
  adapter: mighty(),
  devToolbar: {
    enabled: false,
  },
});
