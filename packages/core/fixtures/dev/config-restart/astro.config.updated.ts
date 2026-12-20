import node from "@gomighty/core/node/adapter";
import { defineConfig } from "astro/config";

export default defineConfig({
  adapter: node(),
  output: "server",
  image: { endpoint: { route: "/unused", entrypoint: "./src/image.ts" } },
  devToolbar: {
    enabled: false,
  },
  integrations: [
    {
      name: "inject-script",
      hooks: {
        "astro:config:setup": ({ injectScript }) => {
          injectScript("head-inline", "window.injectedAfterRestart = true;");
        },
      },
    },
  ],
});
