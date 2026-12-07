import { access } from "node:fs/promises";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import path from "node:path";

import {
  type AstroConfig,
  type AstroInlineConfig,
  type AstroRenderer,
  dev as astroDev,
} from "astro";
import { mergeConfig } from "astro/config";
import type { Element } from "hast";
import type { DevEnvironment, RunnableDevEnvironment, ViteDevServer } from "vite";

import type { MightyDevMiddleware, MightyRenderDevRequest, MightyServerOptions } from "@/types";
import { dotStringToPath } from "@/utils/dotStringToPath";
import { injectTagsIntoHead } from "@/utils/injectTagsIntoHead";

import { MIGHTY_DEV_PLACEHOLDER_ADDRESS } from "./constants";
import type { MightyRenderFunction } from "./render-vite";
import { collectRenderers, loadRenderers } from "./renderers";
import { createResolve } from "./resolve";
import { getInjectedScriptsFromIntegrations } from "./scripts";

const require = createRequire(import.meta.url);
const devDir = path.dirname(require.resolve("@gomighty/core/dev"));

type CapturedAstro = {
  config?: AstroConfig;
  server?: ViteDevServer;
  renderers?: Promise<AstroRenderer[]>;
  injectedScripts?: ReturnType<typeof getInjectedScriptsFromIntegrations>;
};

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
          "astro:server:setup": async ({ server }) => {
            server.listen = async () => {
              return server;
            };
            // HACK: Astro reads httpServer.address() after listen(), and Astro 7's
            // fonts plugin calls httpServer.on(). Neither exists in middleware mode.
            server.httpServer = createServer();
            server.bindCLIShortcuts = () => {};

            // Each restart runs this hook on a replacement server, then Vite copies
            // the replacement's properties onto the first server. Keep the first one.
            astro.server ??= server;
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
    render: async (request: MightyRenderDevRequest) => {
      try {
        const { config, renderers, injectedScripts } = astro;
        if (!config || !renderers || !injectedScripts) {
          throw new Error("Astro did not run the Mighty integration hooks");
        }
        // A restart replaces the SSR environment and its runner, so read it on each render.
        const ssr = viteServer.environments.ssr;
        if (!isRunnable(ssr)) throw new Error("The SSR environment is not runnable");
        const renderModule = await ssr.runner.import(path.join(devDir, "./render-vite.ts"));
        const renderComponent: MightyRenderFunction = renderModule.render;
        const { headInlineScriptTags, pageScripts } = toScriptTags(await injectedScripts);
        const { component, props = {}, context = {}, partial = true, address } = request;

        const componentPath: `${string}.astro` = `${path.join(
          config.srcDir.pathname,
          "pages",
          ...dotStringToPath(component),
        )}.astro`;

        const doesComponentExist = await access(componentPath)
          .then(() => true)
          .catch(() => false);
        if (!doesComponentExist) {
          return { status: 404, content: `Component ${component} not found` };
        }

        const [rawRenderedComponent, styleTags] = await Promise.all([
          renderComponent({
            componentPath,
            props,
            context,
            partial,
            setup: async () => ({
              renderers: await loadRenderers(await renderers, ssr.runner),
              resolve: createResolve(ssr, config.root),
            }),
          }),
          getDevStyles(ssr, path.relative(config.root.pathname, componentPath)).then(
            (styles): Element[] =>
              styles.map((style) => ({
                type: "element",
                tagName: "style",
                properties: {
                  type: "text/css",
                  "data-vite-dev-id": style.id,
                },
                children: [{ type: "text", value: style.content }],
              })),
          ),
        ]);

        // Rewrite image URLs to include the dev address
        const renderedComponent = rawRenderedComponent.replace(
          /(["'(])\/@fs\//g,
          `$1${MIGHTY_DEV_PLACEHOLDER_ADDRESS}/@fs/`,
        );

        const viteClientScript: Element = {
          type: "element",
          tagName: "script",
          properties: {
            type: "module",
            src: `${MIGHTY_DEV_PLACEHOLDER_ADDRESS}/@vite/client`,
          },
          children: [],
        };

        const content = injectTagsIntoHead(
          renderedComponent,
          [...styleTags, viteClientScript, ...pageScripts, ...headInlineScriptTags],
          partial,
        ).replaceAll(MIGHTY_DEV_PLACEHOLDER_ADDRESS, address);

        return { status: 200, content };
      } catch (thrown) {
        const error = thrown instanceof Error ? thrown : new Error(String(thrown));
        viteServer.ssrFixStacktrace(error);

        const hmr = astro.config?.vite.server?.hmr;
        const overlayEnabled = typeof hmr === "object" ? hmr.overlay !== false : hmr !== false;

        if (!overlayEnabled) {
          throw error;
        }

        setTimeout(() => {
          viteServer.environments.client.hot.send({
            type: "error",
            err: {
              // oxlint-disable-next-line typescript/no-misused-spread
              ...error,
              name: error.name,
              message: error.message,
              stack: error.stack ?? "",
            },
          });
        }, 200);

        return {
          status: 500,
          content: `<html><head><title>${error.name}</title><script type="module" src="${request.address}/@vite/client"></script></head><body></body></html>`,
        };
      }
    },
  };
}

// Not Vite's `isRunnableDevEnvironment`: its `instanceof` check fails when Astro
// and Mighty resolve different copies of Vite.
function isRunnable(environment: DevEnvironment): environment is RunnableDevEnvironment {
  return "runner" in environment;
}

type DevStyle = { id: string; content: string };

/**
 * Astro's `astroDevCssPlugin` (astro/dist/vite-plugin-css) serves them from the internal virtual module
 * `virtual:astro:dev-css:<root-relative component path, `.astro` -> `@_@astro`>`, which exports
 * `css: Set<{ id, url, content }>`. We depend on that internal module ID.
 */
async function getDevStyles(ssr: RunnableDevEnvironment, component: string): Promise<DevStyle[]> {
  const mod = await ssr.runner.import(
    `virtual:astro:dev-css:${component.replace(/\.astro$/, "@_@astro")}`,
  );
  const css: Set<DevStyle> = mod.css;
  return [...css];
}

function toScriptTags(
  injectedScripts: Awaited<ReturnType<typeof getInjectedScriptsFromIntegrations>>,
): { headInlineScriptTags: Element[]; pageScripts: Element[] } {
  const headInlineScriptTags: Element[] = injectedScripts
    .filter((script) => script.stage === "head-inline")
    .map((script) => ({
      type: "element",
      tagName: "script",
      properties: {},
      children: [{ type: "text", value: script.content }],
    }));

  const pageScripts: Element[] = injectedScripts.some((script) => script.stage === "page")
    ? [
        {
          type: "element",
          tagName: "script",
          properties: {
            type: "module",
            src: `${MIGHTY_DEV_PLACEHOLDER_ADDRESS}/@id/astro:scripts/page.js`,
          },
          children: [],
        },
      ]
    : [];

  return { headInlineScriptTags, pageScripts };
}
