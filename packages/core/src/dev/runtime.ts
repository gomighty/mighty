import { fileURLToPath } from "node:url";

import type { AstroConfig, AstroRenderer } from "astro";
import type * as AstroContainerModule from "astro/container";
import type { AstroComponentFactory } from "astro/runtime/server/index.js";
import type { Element } from "hast";
import { isRunnableDevEnvironment, type RunnableDevEnvironment, type ViteDevServer } from "vite";

import { runInContext } from "#/context/index";
import type { PageRoute } from "#/render-request/pages";
import { resolveRenderRequest } from "#/render-request/resolveRenderRequest";
import type { MightyDevMiddleware, MightyRenderDevRequest } from "#/types";
import { injectTagsIntoHead } from "#/utils/injectTagsIntoHead";
import { getDevCssModuleId, PAGE_SCRIPT_ID } from "#/utils/moduleIds";

import { MIGHTY_DEV_PLACEHOLDER_ADDRESS } from "./constants";
import { loadRenderers } from "./renderers";
import { createResolve } from "./resolve";
import type { getInjectedScriptsFromIntegrations } from "./scripts";

export type DevAstro = {
  readonly config: AstroConfig;
  readonly server: ViteDevServer;
  readonly renderers: Promise<AstroRenderer[]>;
  readonly injectedScripts: ReturnType<typeof getInjectedScriptsFromIntegrations>;
  /** Astro resolves routes again when page files change. */
  readonly pages: ReadonlyMap<string, PageRoute>;
};

export async function render(
  astro: DevAstro,
  request: MightyRenderDevRequest,
): ReturnType<MightyDevMiddleware["render"]> {
  const { config, server: viteServer, renderers, injectedScripts, pages } = astro;
  try {
    const astroEnv = viteServer.environments.ssr;
    if (!isRunnableDevEnvironment(astroEnv)) throw new Error("The SSR environment is not runnable");

    const resolved = resolveRenderRequest(request, pages);
    if (resolved.kind === "notFound") {
      return resolved.response;
    }

    const { route, partial } = resolved;
    const [container, page, headTags] = await Promise.all([
      createContainer(astroEnv, renderers, config.root),
      importPage(astroEnv, config.root, route.component),
      getHeadTags(astroEnv, injectedScripts, route.component),
    ]);

    const html =
      resolved.kind === "prerendered"
        ? await container.renderToString(page, { partial })
        : await runInContext(resolved.context, () =>
            container.renderToString(page, { props: resolved.props, partial }),
          );

    return {
      status: 200,
      content: pointUrlsAtDevServer(injectTagsIntoHead(html, headTags, partial), request.address),
    };
  } catch (thrown) {
    const error = thrown instanceof Error ? thrown : new Error(String(thrown));
    viteServer.ssrFixStacktrace(error);

    const hmr = config.vite.server?.hmr;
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

async function createContainer(
  astroEnv: RunnableDevEnvironment,
  renderers: Promise<AstroRenderer[]>,
  root: URL,
): Promise<AstroContainerModule.experimental_AstroContainer> {
  const [loadedRenderers, { experimental_AstroContainer }] = await Promise.all([
    renderers.then((astroRenderers) => loadRenderers(astroRenderers, astroEnv.runner)),
    astroEnv.runner.import<typeof AstroContainerModule>("astro/container"),
  ]);
  return experimental_AstroContainer.create({
    renderers: loadedRenderers,
    resolve: createResolve(astroEnv, root),
  });
}

async function importPage(
  astroEnv: RunnableDevEnvironment,
  root: URL,
  component: string,
): Promise<AstroComponentFactory> {
  const module = await astroEnv.runner.import(fileURLToPath(new URL(component, root)));
  return module.default;
}

async function getHeadTags(
  astroEnv: RunnableDevEnvironment,
  injectedScripts: DevAstro["injectedScripts"],
  component: string,
): Promise<Element[]> {
  const [styleTags, scriptTags] = await Promise.all([
    getDevStyleTags(astroEnv, component),
    injectedScripts.then(toScriptTags),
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
  return [...styleTags, viteClientScript, ...scriptTags];
}

function pointUrlsAtDevServer(html: string, address: string): string {
  return html
    .replace(/(["'(])\/@fs\//g, `$1${MIGHTY_DEV_PLACEHOLDER_ADDRESS}/@fs/`)
    .replaceAll(MIGHTY_DEV_PLACEHOLDER_ADDRESS, address);
}

type DevStyle = { id: string; content: string };

async function getDevStyleTags(
  astroEnv: RunnableDevEnvironment,
  component: string,
): Promise<Element[]> {
  const mod = await astroEnv.runner.import(getDevCssModuleId(component));
  const css: Set<DevStyle> = mod.css;
  return [...css].map((style) => ({
    type: "element",
    tagName: "style",
    properties: {
      type: "text/css",
      "data-vite-dev-id": style.id,
    },
    children: [{ type: "text", value: style.content }],
  }));
}

function toScriptTags(
  injectedScripts: Awaited<ReturnType<typeof getInjectedScriptsFromIntegrations>>,
): Element[] {
  const pageScripts: Element[] = injectedScripts.some((script) => script.stage === "page")
    ? [
        {
          type: "element",
          tagName: "script",
          properties: {
            type: "module",
            src: `${MIGHTY_DEV_PLACEHOLDER_ADDRESS}/@id/${PAGE_SCRIPT_ID}`,
          },
          children: [],
        },
      ]
    : [];

  const headInlineScriptTags: Element[] = injectedScripts
    .filter((script) => script.stage === "head-inline")
    .map((script) => ({
      type: "element",
      tagName: "script",
      properties: {},
      children: [{ type: "text", value: script.content }],
    }));

  return [...pageScripts, ...headInlineScriptTags];
}
