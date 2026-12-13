import { fileURLToPath } from "node:url";

import type { AstroConfig, RouteInfo, SSRManifest } from "astro";
import type * as AstroContainerModule from "astro/container";
import type { AstroComponentFactory } from "astro/runtime/server/index.js";
import { isRunnableDevEnvironment, type ViteDevServer } from "vite";

import { tag } from "#/render-request/head";
import { indexPages } from "#/render-request/pages";
import { renderPage, type ServerImplementation } from "#/render-request/renderPage";
import { resolveRenderRequest } from "#/render-request/resolveRenderRequest";
import type { MightyRenderRequest } from "#/types";
import { getDevCssModuleId } from "#/utils/moduleIds";

import { createResolve } from "./resolve";

export type AstroData = {
  config: AstroConfig;
  server: ViteDevServer;
};

type DevStyle = { id: string; content: string };

export async function render(
  { config, server: viteServer }: AstroData,
  request: MightyRenderRequest,
  assetBase: string,
): ReturnType<ServerImplementation<"development">["render"]> {
  try {
    const env = viteServer.environments.ssr;
    if (!isRunnableDevEnvironment(env)) throw new Error("The SSR environment is not runnable");

    const { runner } = env;
    const { routes } = await runner.import<{ routes: RouteInfo[] }>("virtual:astro:routes");
    const pages = indexPages(routes, config.root, config.srcDir);
    const resolved = resolveRenderRequest(request, pages);
    if (resolved.kind === "notFound") return resolved.response;

    const { component } = resolved.route.routeData;
    const { manifest } = await runner.import<{ manifest: SSRManifest }>("virtual:astro:manifest");
    const [{ experimental_AstroContainer }, page] = await Promise.all([
      runner.import<typeof AstroContainerModule>("astro/container"),
      runner.import<{ default: AstroComponentFactory }>(
        fileURLToPath(new URL(component, config.root)),
      ),
    ]);
    // Editing a newly added page can leave Astro’s virtual CSS module serving the old styles.
    const id = getDevCssModuleId(component);
    const cached = env.moduleGraph.getModuleById("\0" + id);
    if (cached) env.moduleGraph.invalidateModule(cached);
    const { css } = await runner.import<{ css: Set<DevStyle> }>(id);
    const assetUrl = (path: string) => assetBase + path;
    const devAssets = Array.from(css, (style) =>
      tag("style", { type: "text/css", "data-vite-dev-id": style.id }, style.content),
    );
    devAssets.push(tag("script", { type: "module", src: assetUrl("/@vite/client") }));
    const result = await renderPage(resolved, page.default, {
      manifest,
      Container: experimental_AstroContainer,
      resolve: createResolve(env, config.root, assetBase),
      assetUrl,
      devAssets,
    });
    result.content = result.content.replace(/(["'(])\/@fs\//g, `$1${assetBase}/@fs/`);
    return result;
  } catch (thrown) {
    const error = thrown instanceof Error ? thrown : new Error(String(thrown));
    viteServer.ssrFixStacktrace(error);

    const hmr = config.vite.server?.hmr;
    const overlayEnabled = typeof hmr === "object" ? hmr.overlay !== false : hmr !== false;

    if (request.partial || !overlayEnabled) {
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
