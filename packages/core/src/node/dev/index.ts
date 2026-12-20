import { createServer } from "node:http";

import { type AstroInlineConfig, dev as astroDev } from "astro";
import { mergeConfig } from "astro/config";
import type { ViteDevServer } from "vite";

import { ASSET_MOUNT } from "#/development/paths";
import { assetMiddleware } from "#/integration";
import type { MightyRenderRequest } from "#/types";

import type { DevelopmentInstance } from "../types";
import { handleAssetRequest } from "./assets";
import { render } from "./runtime";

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
      server: { middlewareMode: true, ...(origin && { origin }) },
      plugins: [assetMiddleware],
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
    handleAssetRequest: (request: Request) => handleAssetRequest(vite.middlewares, request),
  };
}
