import path from "node:path";
import { fileURLToPath } from "node:url";

import type { AstroConfig, RouteInfo, SSRManifest } from "astro";
import type { AstroComponentFactory } from "astro/runtime/server/index.js";
import { isRunnableDevEnvironment, type RunnableDevEnvironment, type ViteDevServer } from "vite";

import { collectHead } from "#/render-request/assets";
import { indexPages } from "#/render-request/pages";
import { renderPage } from "#/render-request/renderPage";
import { resolveRenderRequest } from "#/render-request/resolveRenderRequest";
import type { MightyRenderRequest, MightyRenderResult } from "#/types";

export type AstroData = {
  config: AstroConfig;
  server: ViteDevServer;
};

export async function render(
  { config, server: viteServer }: AstroData,
  request: MightyRenderRequest,
  assetBase: string,
): Promise<Extract<MightyRenderResult, { content: string }>> {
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
    const page = await runner.import<{ default: AstroComponentFactory }>(
      fileURLToPath(new URL(component, config.root)),
    );

    const assetUrl = (file: string) =>
      !file || file.startsWith("data:") ? file : `${assetBase}/${file.replace(/^\//, "")}`;
    const resolve = async (id: string) =>
      assetUrl(await resolveDevModule(env, manifest.rootDir, id));
    const head = collectHead(resolved.route, assetUrl, {
      styles: await loadDevStyles(env, component),
      modules: ["/@vite/client"],
    });
    return await renderPage(resolved, page.default, manifest, { resolve, head });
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

async function loadDevStyles(env: RunnableDevEnvironment, component: string) {
  const moduleId = `virtual:astro:dev-css:${component.replace(/\.astro$/, "@_@astro")}`;
  const { css } = await env.runner.import<{ css: Set<{ id: string; content: string }> }>(moduleId);
  return Array.from(css, ({ id, content }) => ({
    attributes: { type: "text/css", "data-vite-dev-id": id },
    content,
  }));
}

async function resolveDevModule(env: RunnableDevEnvironment, root: URL, id: string) {
  let resolved = await env.pluginContainer.resolveId(id);
  if (!resolved && id.endsWith(".jsx")) {
    resolved = await env.pluginContainer.resolveId(id.slice(0, -4));
  }
  const file = resolved?.id ?? id;
  if (!resolved || !path.isAbsolute(file)) return `/@id/${file}`;
  const rootPath = fileURLToPath(root).replaceAll(path.sep, "/");
  if (file.startsWith(rootPath)) return file.slice(rootPath.length);
  return `/@fs/${file.replace(/^\//, "")}`;
}
