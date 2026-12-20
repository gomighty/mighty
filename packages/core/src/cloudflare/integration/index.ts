import type { AstroIntegration } from "astro";

import { ASSET_MOUNT } from "#/asset-request/paths";
import { assetMiddleware, configureAssets } from "#/integration";

import { developmentPlugin } from "./dev.ts";

export default function mighty(): AstroIntegration {
  return {
    name: "mighty-cloudflare",
    hooks: {
      "astro:config:setup": (options) => {
        configureAssets(options);
        if (options.command !== "dev") return;
        options.updateConfig({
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
