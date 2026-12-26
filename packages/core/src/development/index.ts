import { createServer } from "node:http";

import { type AstroInlineConfig, dev as astroDev } from "astro";
import { mergeConfig } from "astro/config";
import type { ViteDevServer } from "vite";

import { createImageHandler } from "#/asset-request/image";
import { ASSET_MOUNT, IMAGE_ROUTE, imagePath, isDevAsset } from "#/asset-request/paths";
import type { DevelopmentInstance, MightyRenderRequest } from "#/types";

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
  let resolvedBase: string;
  let imageEndpoint: string;

  const mightyConfig: AstroInlineConfig = {
    vite: {
      base: ASSET_MOUNT,
      server: { middlewareMode: true, ...(origin && { origin }) },
    },
    integrations: [
      {
        name: "mighty:middleware",
        hooks: {
          "astro:config:done": ({ config }) => {
            resolvedBase = config.base;
          },
          "astro:server:setup": ({ server }) => {
            server.listen = async () => server;
            // HACK: Astro reads httpServer.address() after listen(), and Astro 7's
            // fonts plugin calls httpServer.on(). Neither exists in middleware mode.
            server.httpServer = createServer();
            server.bindCLIShortcuts = () => {};

            // Keep the previous base active until the replacement server is ready.
            imageEndpoint = imagePath(resolvedBase);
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
      const { url } = request;
      const query = url.indexOf("?");
      const { pathname } = new URL(query === -1 ? url : url.slice(0, query));
      if (
        pathname.endsWith(IMAGE_ROUTE) &&
        (request.method === "GET" || request.method === "HEAD")
      ) {
        if (pathname !== imageEndpoint) return undefined;
        const image = await createImageHandler((await loadSsr(vite)).manifest);
        return image(request);
      }
      if (isDevAsset(pathname)) return serveViteAsset(vite.middlewares, request);
      return undefined;
    },
  };
}
