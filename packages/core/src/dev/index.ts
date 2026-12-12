import { createServer } from "node:http";

import { type AstroInlineConfig, dev as astroDev } from "astro";
import { mergeConfig } from "astro/config";

import { indexPages } from "#/render-request/pages";
import type { MightyDevMiddleware, MightyServerOptions } from "#/types";

import { collectRenderers } from "./renderers";
import { type AstroData, render } from "./runtime";
import { getInjectedScriptsFromIntegrations } from "./scripts";

/**
 * Starts the Mighty development server.
 */
export async function dev(options: MightyServerOptions): Promise<MightyDevMiddleware> {
  const astroData = await startAstroDev(options.config ?? {});

  return {
    viteMiddleware: astroData.server.middlewares,
    stop: () => astroData.server.close(),
    render: (request) => render(astroData, request),
  };
}

async function startAstroDev(userConfig: AstroInlineConfig): Promise<AstroData> {
  const astroData: Partial<AstroData> = { pages: new Map() };

  const mightyConfig: AstroInlineConfig = {
    vite: {
      server: {
        middlewareMode: true,
        cors: false,
      },
      plugins: [
        {
          name: "mighty-remove-unhandled-rejection-listener-hack",
          closeBundle() {
            // HACK: We remove the "unhandledRejection" event listener added by Astro
            // https://github.com/withastro/astro/blob/eadc9dd277d0075d7bff0e33c7a86f3fb97fdd61/packages/astro/src/vite-plugin-astro-server/plugin.ts#L125
            // The original removal logic assumes a Vite server is running, which is not the case in middleware mode
            process.removeAllListeners("unhandledRejection");
          },
        },
      ],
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

  await astroDev(mergeConfig(mightyConfig, userConfig));

  if (!isComplete(astroData)) {
    throw new Error("Astro did not run the Mighty integration hooks");
  }
  return astroData;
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
