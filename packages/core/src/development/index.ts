import { createServer } from "node:http";

import { type AstroInlineConfig, dev as astroDev } from "astro";
import { mergeConfig } from "astro/config";
import type { ViteDevServer } from "vite";

import { createImageHandler } from "#src/asset-request/image";
import { ASSET_MOUNT, IMAGE_ROUTE, isDevAsset } from "#src/asset-request/paths";
import type { DevelopmentInstance, MightyRenderRequest } from "#src/types";

import { serveViteAsset } from "./assets.ts";
import { loadSsr, render } from "./render.ts";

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
      const { pathname } = new URL(request.url);
      if (
        pathname.endsWith(IMAGE_ROUTE) &&
        (request.method === "GET" || request.method === "HEAD")
      ) {
        const image = await createImageHandler((await loadSsr(vite)).manifest);
        return image(request);
      }
      if (isDevAsset(pathname)) return serveViteAsset(vite.middlewares, request);
      return undefined;
    },
  };
}
