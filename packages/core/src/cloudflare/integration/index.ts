import type { AstroIntegration } from "astro";

import { ASSET_MOUNT } from "#/development/paths";
import { assetMiddleware, unusedPublicDir } from "#/integration";

import { developmentPlugin } from "./dev.ts";

export default function mighty(): AstroIntegration {
  return {
    name: "mighty-cloudflare",
    hooks: {
      "astro:config:setup": ({ command, config, updateConfig }) => {
        updateConfig({ publicDir: unusedPublicDir(config.root) });
        if (command !== "dev") return;
        updateConfig({
          vite: {
            base: ASSET_MOUNT,
            server: { ws: { path: "hmr" } },
            plugins: [assetMiddleware, developmentPlugin()],
          },
        });
      },
    },
  };
}
