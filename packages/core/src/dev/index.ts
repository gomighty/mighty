import { createServer } from "node:http";

import { type AstroInlineConfig, dev as astroDev } from "astro";
import { mergeConfig } from "astro/config";

import type { MightyRenderRequest } from "#/types";

import { assetMiddleware, handleAssetRequest, ASSET_MOUNT } from "./assets";
import { setupDevImages } from "./images";
import { type AstroData, render } from "./runtime";

type DevelopmentServer = {
  mode: "development";
  stop: () => Promise<void>;
  render: (request: MightyRenderRequest) => ReturnType<typeof render>;
  handleAssetRequest: (request: Request) => Promise<Response | undefined>;
};

export async function createDevelopmentServer(
  userConfig: AstroInlineConfig = {},
  assetOrigin?: string,
): Promise<DevelopmentServer> {
  const origin = assetOrigin ? new URL(assetOrigin).origin : "";
  const assetBase = origin + ASSET_MOUNT;
  const astroData: Partial<AstroData> = {};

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
          "astro:config:setup": setupDevImages(assetBase),
          "astro:config:done": ({ config }) => {
            astroData.config = config;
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
  return Boolean(astroData.config && astroData.server);
}
