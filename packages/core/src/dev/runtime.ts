import { fileURLToPath } from "node:url";

import type { AstroConfig, AstroRenderer } from "astro";
import type * as AstroContainerModule from "astro/container";
import type { AstroComponentFactory } from "astro/runtime/server/index.js";
import type { Element } from "hast";
import { isRunnableDevEnvironment, type RunnableDevEnvironment, type ViteDevServer } from "vite";

import { runInContext } from "#/context/index";
import type { PageRoute } from "#/render-request/pages";
import { resolveRenderRequest } from "#/render-request/resolveRenderRequest";
import type { MightyRenderRequest, MightyRenderResult } from "#/types";
import { injectTagsIntoHead } from "#/utils/injectTagsIntoHead";
import { getDevCssModuleId, PAGE_SCRIPT_ID } from "#/utils/moduleIds";

import { loadRenderers } from "./renderers";
import { createResolve } from "./resolve";
import type { InjectedScript } from "./scripts";

export type AstroData = {
  config: AstroConfig;
  server: ViteDevServer;
  renderers: AstroRenderer[];
  injectedScripts: InjectedScript[];
  pages: ReadonlyMap<string, PageRoute>;
};

export async function render(
  astroData: AstroData,
  request: MightyRenderRequest,
  assetBase: string,
): Promise<Extract<MightyRenderResult, { content: string }>> {
  const { config, server: viteServer, renderers, injectedScripts, pages } = astroData;
  try {
    const astroEnv = viteServer.environments.ssr;
    if (!isRunnableDevEnvironment(astroEnv)) throw new Error("The SSR environment is not runnable");

    const resolved = resolveRenderRequest(request, pages);
    if (resolved.kind === "notFound") {
      return resolved.response;
    }

    const { route, partial } = resolved;
    const [container, page, headTags] = await Promise.all([
      createContainer(astroEnv, renderers, config.root, assetBase),
      astroEnv.runner
        .import<{ default: AstroComponentFactory }>(
          fileURLToPath(new URL(route.component, config.root)),
        )
        .then((module) => module.default),
      getHeadTags(astroEnv, injectedScripts, route.component, assetBase),
    ]);

    const html =
      resolved.kind === "prerendered"
        ? await container.renderToString(page, { partial })
        : await runInContext(resolved.context, () =>
            container.renderToString(page, { props: resolved.props, partial }),
          );

    return {
      status: 200,
      content: injectTagsIntoHead(html, headTags, partial).replace(
        /(["'(])\/@fs\//g,
        `$1${assetBase}/@fs/`,
      ),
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
      content: `<html><head><title>${error.name}</title><script type="module" src="${assetBase}/@vite/client"></script></head><body></body></html>`,
    };
  }
}

async function createContainer(
  astroEnv: RunnableDevEnvironment,
  renderers: AstroRenderer[],
  root: URL,
  assetBase: string,
): Promise<AstroContainerModule.experimental_AstroContainer> {
  const [loadedRenderers, { experimental_AstroContainer }] = await Promise.all([
    loadRenderers(renderers, astroEnv.runner),
    astroEnv.runner.import<typeof AstroContainerModule>("astro/container"),
  ]);
  return experimental_AstroContainer.create({
    renderers: loadedRenderers,
    resolve: createResolve(astroEnv, root, assetBase),
  });
}

async function getHeadTags(
  astroEnv: RunnableDevEnvironment,
  injectedScripts: InjectedScript[],
  component: string,
  assetBase: string,
): Promise<Element[]> {
  const styleTags = await getDevStyleTags(astroEnv, component);
  const viteClientScript: Element = {
    type: "element",
    tagName: "script",
    properties: {
      type: "module",
      src: `${assetBase}/@vite/client`,
    },
    children: [],
  };
  return [...styleTags, viteClientScript, ...toScriptTags(injectedScripts, assetBase)];
}

type DevStyle = { id: string; content: string };

async function getDevStyleTags(
  astroEnv: RunnableDevEnvironment,
  component: string,
): Promise<Element[]> {
  const { css } = await astroEnv.runner.import<{ css: Set<DevStyle> }>(
    getDevCssModuleId(component),
  );
  return Array.from(css, (style) => ({
    type: "element",
    tagName: "style",
    properties: {
      type: "text/css",
      "data-vite-dev-id": style.id,
    },
    children: [{ type: "text", value: style.content }],
  }));
}

function toScriptTags(injectedScripts: InjectedScript[], assetBase: string): Element[] {
  const pageScripts: Element[] = injectedScripts.some((script) => script.stage === "page")
    ? [
        {
          type: "element",
          tagName: "script",
          properties: {
            type: "module",
            src: `${assetBase}/@id/${PAGE_SCRIPT_ID}`,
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
