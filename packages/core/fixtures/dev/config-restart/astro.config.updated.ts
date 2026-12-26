import mighty from "@gomighty/core/astro";
import { defineConfig } from "astro/config";

export default defineConfig({
  adapter: mighty(),
  base: "/store/",
  output: "server",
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
