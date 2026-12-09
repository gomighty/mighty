import { createServer } from "node:http";

import { type AstroInlineConfig, dev as astroDev } from "astro";
import { mergeConfig } from "astro/config";

import { indexPages } from "#/render-request/index";
import type { MightyDevMiddleware, MightyServerOptions } from "#/types";

import { collectRenderers } from "./renderers";
import { type CapturedAstro, render } from "./runtime";
import { getInjectedScriptsFromIntegrations } from "./scripts";

/**
 * Starts the Mighty development server.
 */
export async function dev(options: MightyServerOptions): Promise<MightyDevMiddleware> {
  const astro: CapturedAstro = {};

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
          "astro:config:done": ({ config }) => {
            astro.config = config;
            astro.renderers = collectRenderers(config.integrations);
            astro.injectedScripts = getInjectedScriptsFromIntegrations(config.integrations);
          },
          "astro:routes:resolved": ({ routes, logger }) => {
            if (!astro.config) return;
            astro.pages = indexPages(
              routes.map((route) => ({
                component: route.entrypoint,
                type: route.type,
                origin: route.origin,
                params: route.params,
                prerender: route.isPrerendered,
              })),
              astro.config.root,
              astro.config.srcDir,
            );
            if (astro.pages.dottedFiles.length > 0) {
              logger.warn(
                `These files are not pages, because dots in page names separate directories. Rename them to render them: ${astro.pages.dottedFiles.join(", ")}`,
              );
            }
          },
          "astro:server:setup": async ({ server }) => {
            server.listen = async () => {
              return server;
            };
            // HACK: Astro reads httpServer.address() after listen(), and Astro 7's
            // fonts plugin calls httpServer.on(). Neither exists in middleware mode.
            server.httpServer = createServer();
            server.bindCLIShortcuts = () => {};

            astro.server = server;
          },
        },
      },
    ],
  };

  await astroDev(mergeConfig(mightyConfig, options.config ?? {}));

  const viteServer = astro.server;
  if (!viteServer) {
    throw new Error("Astro did not run the Mighty integration hooks");
  }

  return {
    viteMiddleware: viteServer.middlewares,
    stop: () => viteServer.close(),
    render: (request) => render(astro, viteServer, request),
  };
}
