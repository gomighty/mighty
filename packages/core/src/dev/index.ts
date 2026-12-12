import { createServer } from "node:http";

import { type AstroInlineConfig, dev as astroDev } from "astro";
import { mergeConfig } from "astro/config";
import type { ViteDevServer } from "vite";

import { indexPages, type PageRoute } from "#/render-request/pages";
import type { MightyDevMiddleware, MightyServerOptions } from "#/types";

import { collectRenderers } from "./renderers";
import { type DevAstro, render } from "./runtime";
import { getInjectedScriptsFromIntegrations } from "./scripts";

/**
 * Starts the Mighty development server.
 */
export async function dev(options: MightyServerOptions): Promise<MightyDevMiddleware> {
  const astro = await startAstroDev(options.config ?? {});

  return {
    viteMiddleware: astro.server.middlewares,
    stop: () => astro.server.close(),
    render: (request) => render(astro, request),
  };
}

async function startAstroDev(userConfig: AstroInlineConfig): Promise<DevAstro> {
  // Astro reruns astro:config:done and astro:routes:resolved when the config file changes.
  let configured: Pick<DevAstro, "config" | "renderers" | "injectedScripts"> | undefined;
  const getConfigured = () => {
    if (!configured) {
      throw new Error("Astro did not run astro:config:done");
    }
    return configured;
  };
  let server: ViteDevServer | undefined;
  let pages: ReadonlyMap<string, PageRoute> = new Map();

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
            configured = {
              config,
              renderers: collectRenderers(config.integrations),
              injectedScripts: getInjectedScriptsFromIntegrations(config.integrations),
            };
          },
          "astro:routes:resolved": ({ routes }) => {
            const { config } = getConfigured();
            pages = indexPages(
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
          "astro:server:setup": (options) => {
            const viteServer = options.server;
            viteServer.listen = async () => {
              return viteServer;
            };
            // HACK: Astro reads httpServer.address() after listen(), and Astro 7's
            // fonts plugin calls httpServer.on(). Neither exists in middleware mode.
            viteServer.httpServer = createServer();
            viteServer.bindCLIShortcuts = () => {};

            server = viteServer;
          },
        },
      },
    ],
  };

  await astroDev(mergeConfig(mightyConfig, userConfig));

  getConfigured();
  if (!server) {
    throw new Error("Astro did not run astro:server:setup");
  }

  return {
    server,
    get config() {
      return getConfigured().config;
    },
    get renderers() {
      return getConfigured().renderers;
    },
    get injectedScripts() {
      return getConfigured().injectedScripts;
    },
    get pages() {
      return pages;
    },
  };
}
