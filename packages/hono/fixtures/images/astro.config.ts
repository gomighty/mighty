import node from "@gomighty/hono/astro/node";
import { defineConfig } from "astro/config";

export default defineConfig({
  output: "server",
  adapter: node(),
  srcDir: "../cloudflare/astro/src/",
  devToolbar: { enabled: false },
  base: "/site/",
  trailingSlash: "always",
  image: { endpoint: { route: "/custom", entrypoint: undefined }, domains: ["127.0.0.1"] },
});
