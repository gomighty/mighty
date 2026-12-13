import { createServer } from "node:http";

import { type AstroInlineConfig, dev as astroDev } from "astro";
import { mergeConfig } from "astro/config";

import { indexPages } from "#/render-request/pages";
import type { MightyServer } from "#/types";

import { assetMiddleware, handleAssetRequest, ASSET_MOUNT } from "./assets";
import { collectRenderers } from "./renderers";
import { type AstroData, render } from "./runtime";
import { getInjectedScriptsFromIntegrations } from "./scripts";

export async function createDevelopmentServer(
  userConfig: AstroInlineConfig = {},
  assetOrigin?: string,
): Promise<MightyServer> {
  const origin = assetOrigin ? new URL(assetOrigin).origin : "";
  const assetBase = origin + ASSET_MOUNT;
  const astroData: Partial<AstroData> = { pages: new Map() };

  const mightyConfig: AstroInlineConfig = {
    vite: {
      base: ASSET_MOUNT,
      server: { middlewareMode: true, ...(origin && { origin }) },
      plugins: [assetMiddleware],
    },
    integrations: [
      {
        name: "mighty-integration",
        hooks: {
          "astro:config:done": async ({ config }) => {
            [astroData.renderers, astroData.injectedScripts] = await Promise.all([
              collectRenderers(config.integrations),
              getInjectedScriptsFromIntegrations(config.integrations),
            ]);
            astroData.config = config;
          },
          "astro:routes:resolved": ({ routes }) => {
            const { config } = astroData;
            if (!config) {
              throw new Error("Astro resolved routes before running astro:config:done");
            }
            astroData.pages = indexPages(
              routes.map((route) => ({
                component: route.entrypoint,
                type: route.type,
                origin: route.origin,
                params: route.params,
                prerender: route.isPrerendered,
              })),
              config.root,
              config.srcDir,
            );
          },
          "astro:server:setup": ({ server }) => {
            server.listen = async () => {
              return server;
            };
            // HACK: Astro reads httpServer.address() after listen(), and Astro 7's
            // fonts plugin calls httpServer.on(). Neither exists in middleware mode.
            server.httpServer = createServer();
            server.bindCLIShortcuts = () => {};

            astroData.server = server;
          },
        },
      },
    ],
  };

  const astro = await astroDev(mergeConfig(userConfig, mightyConfig));

  if (!isComplete(astroData)) {
    await astro.stop();
    throw new Error("Astro did not run the Mighty integration hooks");
  }
  return {
    mode: "development",
    stop: () => astro.stop(),
    render: (request) => render(astroData, request, assetBase),
    handleAssetRequest: (request) => handleAssetRequest(astroData.server.middlewares, request),
  };
}

function isComplete(astroData: Partial<AstroData>): astroData is AstroData {
  return Boolean(
    astroData.config &&
    astroData.server &&
    astroData.renderers &&
    astroData.injectedScripts &&
    astroData.pages,
  );
}
