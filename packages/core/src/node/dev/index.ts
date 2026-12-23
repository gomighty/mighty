import { createServer } from "node:http";

import { type AstroInlineConfig, dev as astroDev } from "astro";
import { mergeConfig } from "astro/config";
import type { ViteDevServer } from "vite";

import { dispatchAssetRequest } from "#/asset-request/handler";
import { createImageHandler } from "#/asset-request/image";
import { ASSET_MOUNT } from "#/asset-request/paths";
import type { MightyRenderRequest } from "#/types";

import type { DevelopmentInstance } from "../types";
import { serveViteAsset } from "./assets";
import { loadSsr, render } from "./runtime";

export function createDevelopmentInstance(
  config?: AstroInlineConfig,
  assetOrigin?: string,
): Promise<DevelopmentInstance>;
export async function createDevelopmentInstance(
  userConfig: AstroInlineConfig = {},
  assetOrigin?: string,
) {
  const origin = assetOrigin ? new URL(assetOrigin).origin : "";
  const assetBase = origin + ASSET_MOUNT;
  let vite: ViteDevServer;

  const mightyConfig: AstroInlineConfig = {
    vite: {
      base: ASSET_MOUNT,
      plugins: [
        {
          name: "mighty:middleware",
          enforce: "pre",
          // Merging two vite.server objects before Astro hands off to Vite
          // copies server.ws options through Vite's deprecated server.hmr setters.
          config: () => ({ server: { middlewareMode: true, ...(origin && { origin }) } }),
        },
      ],
    },
    integrations: [
      {
        name: "mighty:middleware",
        hooks: {
          "astro:server:setup": ({ server }) => {
            server.listen = async () => server;
            // HACK: Astro reads httpServer.address() after listen(), and Astro 7's
            // fonts plugin calls httpServer.on(). Neither exists in middleware mode.
            server.httpServer = createServer();
            server.bindCLIShortcuts = () => {};

            vite = server;
          },
        },
      },
    ],
  };

  const astro = await astroDev(mergeConfig(userConfig, mightyConfig));

  return {
    mode: "development" as const,
    stop: () => astro.stop(),
    render: (request: MightyRenderRequest) => render(vite, request, assetBase),
    async handleAssetRequest(request: Request) {
      if (request.method !== "GET" && request.method !== "HEAD") return undefined;
      return dispatchAssetRequest(request, {
        image: async (asset) => {
          const image = await createImageHandler((await loadSsr(vite)).manifest);
          return image(asset);
        },
        development: (asset) => serveViteAsset(vite.middlewares, asset),
      });
    },
  };
}
