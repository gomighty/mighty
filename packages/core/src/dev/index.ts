import { access } from "node:fs/promises";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import path from "node:path";

import { type AstroConfig, type AstroInlineConfig, dev as astroDev } from "astro";
import { mergeConfig } from "astro/config";
import type { Element } from "hast";
import type { ErrorPayload, ViteDevServer } from "vite";

import type { MightyDevMiddleware, MightyRenderDevRequest, MightyServerOptions } from "@/types";
import { dotStringToPath } from "@/utils/dotStringToPath";
import { injectTagsIntoHead } from "@/utils/injectTagsIntoHead";

import { MIGHTY_DEV_PLACEHOLDER_ADDRESS } from "./constants";
import type { MightyRenderFunction, MightyStartContainerFunction } from "./render-vite";
import { loadRenderersFromIntegrations } from "./renderers";
import { createResolve } from "./resolve";
import { getInjectedScriptsFromIntegrations } from "./scripts";

const require = createRequire(import.meta.url);
const devDir = path.join(path.dirname(require.resolve("@gomighty/core/dev")));

/**
 * Starts the Mighty development server.
 */
export async function dev(options: MightyServerOptions): Promise<MightyDevMiddleware> {
  const hooked: { config?: AstroConfig; server?: ViteDevServer } = {};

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
            hooked.config = config;
          },
          "astro:server:setup": async ({ server }) => {
            server.listen = async () => {
              return server;
            };
            // HACK: Astro reads httpServer.address() after listen(), and Astro 7's
            // fonts plugin calls httpServer.on(). Neither exists in middleware mode.
            server.httpServer = createServer();
            server.bindCLIShortcuts = () => {};

            hooked.server = server;
          },
        },
      },
    ],
  };

  await astroDev(mergeConfig(mightyConfig, options.config ?? {}));

  const { config: finalConfig, server: viteServer } = hooked;
  if (!finalConfig || !viteServer) {
    throw new Error("Astro did not run the Mighty integration hooks");
  }

  // We need to import the renderers here and not in the render-vite.ts file. Not sure why...
  const loadedRenderers = await loadRenderersFromIntegrations(finalConfig.integrations, viteServer);

  const renderModule = await viteServer.ssrLoadModule(path.join(devDir, "./render-vite.ts"));
  if (!isRenderModule(renderModule)) {
    throw new Error("render-vite.ts does not export render() and createContainer()");
  }
  const { render: renderComponent, createContainer } = renderModule;

  const resolve = createResolve(viteServer.environments.ssr, finalConfig.root);

  await createContainer(loadedRenderers, resolve);

  const injectedScripts = await getInjectedScriptsFromIntegrations(finalConfig.integrations);

  const headInlineScriptTags: Element[] = injectedScripts
    .filter((script) => script.stage === "head-inline")
    .map((script) => ({
      type: "element",
      tagName: "script",
      properties: {},
      children: [{ type: "text", value: script.content }],
    }));

  const getPageScripts: () => Element[] = injectedScripts.some((script) => script.stage === "page")
    ? () => [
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
    : () => [];

  return {
    viteMiddleware: viteServer.middlewares,
    stop: () => viteServer.close(),
    render: async (request: MightyRenderDevRequest) => {
      try {
        const { component, props = {}, context = {}, partial = true, address } = request;

        const componentPath: `${string}.astro` = `${path.join(
          finalConfig.srcDir.pathname,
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
          }),
          getDevStyles(viteServer, path.relative(finalConfig.root.pathname, componentPath)).then(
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
          [...styleTags, viteClientScript, ...getPageScripts(), ...headInlineScriptTags],
          partial,
        ).replaceAll(MIGHTY_DEV_PLACEHOLDER_ADDRESS, address);

        return { status: 200, content };
      } catch (thrown) {
        const error = thrown instanceof Error ? thrown : new Error(String(thrown));
        viteServer.ssrFixStacktrace(error);

        const hmr = finalConfig.vite.server?.hmr;
        const overlayEnabled = typeof hmr === "object" ? hmr.overlay !== false : hmr !== false;

        if (!overlayEnabled) {
          throw error;
        }

        setTimeout(() => {
          viteServer.environments.client.hot.send({
            type: "error",
            err: toOverlayError(error),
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

function isRenderModule(
  mod: Record<string, unknown>,
): mod is { render: MightyRenderFunction; createContainer: MightyStartContainerFunction } {
  return typeof mod.render === "function" && typeof mod.createContainer === "function";
}

/** Builds the overlay payload, keeping the compiler's location and code frame when present. */
function toOverlayError(error: Error): ErrorPayload["err"] {
  const err: ErrorPayload["err"] = { message: error.message, stack: error.stack ?? "" };
  if ("id" in error && typeof error.id === "string") err.id = error.id;
  if ("frame" in error && typeof error.frame === "string") err.frame = error.frame;
  if ("plugin" in error && typeof error.plugin === "string") err.plugin = error.plugin;
  if (
    "loc" in error &&
    typeof error.loc === "object" &&
    error.loc !== null &&
    "line" in error.loc &&
    typeof error.loc.line === "number" &&
    "column" in error.loc &&
    typeof error.loc.column === "number"
  ) {
    const file =
      "file" in error.loc && typeof error.loc.file === "string" ? error.loc.file : undefined;
    err.loc = { file, line: error.loc.line, column: error.loc.column };
  }
  return err;
}

type DevStyle = { id: string; content: string };

function isDevStyle(value: unknown): value is DevStyle {
  return (
    typeof value === "object" &&
    value !== null &&
    "id" in value &&
    typeof value.id === "string" &&
    "content" in value &&
    typeof value.content === "string"
  );
}

/**
 * Returns the styles Astro collected for a component in dev.
 *
 * Astro's `astroDevCssPlugin` (astro/dist/vite-plugin-css) serves them from the internal virtual module
 * `virtual:astro:dev-css:<root-relative component path, `.astro` -> `@_@astro`>`, which exports
 * `css: Set<{ id, url, content }>`. We depend on that internal module ID.
 */
async function getDevStyles(viteServer: ViteDevServer, component: string): Promise<DevStyle[]> {
  const mod = await viteServer.ssrLoadModule(
    `virtual:astro:dev-css:${component.replace(/\.astro$/, "@_@astro")}`,
  );
  if (!(mod.css instanceof Set)) {
    throw new Error(`Astro's dev CSS module for ${component} does not export a css Set`);
  }
  return [...mod.css].filter(isDevStyle);
}
