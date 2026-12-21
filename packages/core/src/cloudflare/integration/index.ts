import type { AstroIntegration } from "astro";

import { unusedPublicDir } from "#/asset-request/integration";
import { ASSET_MOUNT, IMAGE_ROUTE } from "#/asset-request/paths";
import { pageRegistry } from "#/integration/page-registry";

import { backendAssets } from "./assets.ts";
import { developmentPlugin } from "./dev.ts";

export default function mighty(): AstroIntegration {
  return {
    name: "mighty-cloudflare",
    hooks: {
      "astro:config:setup": ({ command, config, updateConfig }) => {
        updateConfig({
          integrations: [pageRegistry(), backendAssets()],
          publicDir: unusedPublicDir(config.root),
          image: { endpoint: { route: IMAGE_ROUTE } },
        });
        if (command !== "dev") return;
        updateConfig({
          vite: {
            base: ASSET_MOUNT,
            server: { ws: { path: "hmr" } },
            plugins: [developmentPlugin()],
          },
        });
      },
    },
  };
}
