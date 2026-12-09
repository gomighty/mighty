import { fileURLToPath } from "node:url";

import type { AstroConfig, AstroRenderer } from "astro";
import type * as AstroContainerModule from "astro/container";
import type { Element } from "hast";
import { isRunnableDevEnvironment, type RunnableDevEnvironment, type ViteDevServer } from "vite";

import { runInContext } from "#/context/index";
import { runOutsideContext } from "#/context/store";
import { type PageIndex, type PageRoute, resolveRenderRequest } from "#/render-request/index";
import type { MightyDevMiddleware, MightyRenderDevRequest } from "#/types";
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
  pages?: PageIndex<PageRoute>;
};

export async function render(
  astro: CapturedAstro,
  viteServer: ViteDevServer,
  request: MightyRenderDevRequest,
): ReturnType<MightyDevMiddleware["render"]> {
  try {
    const { config, renderers, injectedScripts, pages } = astro;
    if (!config || !renderers || !injectedScripts || !pages) {
      throw new Error("Astro did not run the Mighty integration hooks");
    }
    const astroEnv = viteServer.environments.ssr;
    if (!isRunnableDevEnvironment(astroEnv)) throw new Error("The SSR environment is not runnable");

    const resolved = resolveRenderRequest(request, pages);
    if (resolved.kind === "notFound") {
      return resolved.response;
    }

    const loadPage = async (route: PageRoute) => {
      const [loadedRenderers, { headInlineScriptTags, pageScripts }, astroContainerModule] =
        await Promise.all([
          renderers.then((astroRenderers) => loadRenderers(astroRenderers, astroEnv.runner)),
          injectedScripts.then(toScriptTags),
          astroEnv.runner.import<typeof AstroContainerModule>("astro/container"),
        ]);
      const [container, component, styleTags] = await Promise.all([
        astroContainerModule.experimental_AstroContainer.create({
          renderers: loadedRenderers,
          resolve: createResolve(astroEnv, config.root),
        }),
        astroEnv.runner
          .import(fileURLToPath(new URL(route.component, config.root)))
          .then((module) => module.default),
        getDevStyles(astroEnv, route.component).then((styles) => styles.map(toStyleTag)),
      ]);

      const viteClientScript: Element = {
        type: "element",
        tagName: "script",
        properties: {
          type: "module",
          src: `${MIGHTY_DEV_PLACEHOLDER_ADDRESS}/@vite/client`,
        },
        children: [],
      };
      const headTags = [...styleTags, viteClientScript, ...pageScripts, ...headInlineScriptTags];

      return async (props: Record<string, unknown>, partial: boolean) =>
        injectTagsIntoHead(
          await container.renderToString(component, { props, partial }),
          headTags,
          partial,
        );
    };

    // Dev renders Prerendered pages on demand, without the caller's Shared context, as the build would.
    const content =
      resolved.kind === "prerendered"
        ? await runOutsideContext(async () => {
            const renderPage = await loadPage(resolved.route);
            return renderPage({}, resolved.partial);
          })
        : await loadPage(resolved.route).then((renderPage) =>
            runInContext(resolved.context, () => renderPage(resolved.props, resolved.partial)),
          );

    return {
      status: 200,
      content: makeFsUrlsAbsolute(content).replaceAll(
        MIGHTY_DEV_PLACEHOLDER_ADDRESS,
        request.address,
      ),
    };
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

function makeFsUrlsAbsolute(html: string): string {
  return html.replace(/(["'(])\/@fs\//g, `$1${MIGHTY_DEV_PLACEHOLDER_ADDRESS}/@fs/`);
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

function toStyleTag(style: DevStyle): Element {
  return {
    type: "element",
    tagName: "style",
    properties: {
      type: "text/css",
      "data-vite-dev-id": style.id,
    },
    children: [{ type: "text", value: style.content }],
  };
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
