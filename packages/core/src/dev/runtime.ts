import { access } from "node:fs/promises";
import path from "node:path";

import type { AstroConfig, AstroRenderer } from "astro";
import type * as AstroContainerModule from "astro/container";
import type { AstroComponentFactory } from "astro/runtime/server/index.js";
import type { Element } from "hast";
import { isRunnableDevEnvironment, type RunnableDevEnvironment, type ViteDevServer } from "vite";

import { runInContext } from "#/context/index";
import type { MightyDevMiddleware, MightyRenderDevRequest } from "#/types";
import { dotStringToPath } from "#/utils/dotStringToPath";
import { injectTagsIntoHead } from "#/utils/injectTagsIntoHead";

import { MIGHTY_DEV_PLACEHOLDER_ADDRESS } from "./constants";
import { loadRenderers } from "./renderers";
import { createResolve } from "./resolve";
import type { getInjectedScriptsFromIntegrations } from "./scripts";

export type CapturedAstro = {
  config?: AstroConfig;
  server?: ViteDevServer;
  renderers?: Promise<AstroRenderer[]>;
  injectedScripts?: ReturnType<typeof getInjectedScriptsFromIntegrations>;
};

export async function render(
  astro: CapturedAstro,
  viteServer: ViteDevServer,
  request: MightyRenderDevRequest,
): ReturnType<MightyDevMiddleware["render"]> {
  try {
    const { config, renderers, injectedScripts } = astro;
    if (!config || !renderers || !injectedScripts) {
      throw new Error("Astro did not run the Mighty integration hooks");
    }
    const astroEnv = viteServer.environments.ssr;
    if (!isRunnableDevEnvironment(astroEnv)) throw new Error("The SSR environment is not runnable");
    const loadedRenderers = await loadRenderers(await renderers, astroEnv.runner);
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

    const { experimental_AstroContainer: AstroContainer }: typeof AstroContainerModule =
      await astroEnv.runner.import("astro/container");
    const container = await AstroContainer.create({
      renderers: loadedRenderers,
      resolve: createResolve(astroEnv, config.root),
    });
    const componentModule: AstroComponentFactory = (await astroEnv.runner.import(componentPath))
      .default;

    const [rawRenderedComponent, styleTags] = await Promise.all([
      runInContext(context, () => container.renderToString(componentModule, { props, partial })),
      getDevStyles(astroEnv, path.relative(config.root.pathname, componentPath)).then(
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
}

type DevStyle = { id: string; content: string };

/**
 * Astro's `astroDevCssPlugin` (astro/dist/vite-plugin-css) serves them from the internal virtual module
 * `virtual:astro:dev-css:<root-relative component path, `.astro` -> `@_@astro`>`, which exports
 * `css: Set<{ id, url, content }>`. We depend on that internal module ID.
 */
async function getDevStyles(
  astroEnv: RunnableDevEnvironment,
  component: string,
): Promise<DevStyle[]> {
  const mod = await astroEnv.runner.import(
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
