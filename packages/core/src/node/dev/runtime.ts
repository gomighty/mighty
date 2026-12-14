import path from "node:path";
import { fileURLToPath } from "node:url";

import type { AstroConfig, RouteInfo, SSRManifest } from "astro";
import type { AstroComponentFactory } from "astro/runtime/server/index.js";
import { isRunnableDevEnvironment, type RunnableDevEnvironment, type ViteDevServer } from "vite";

import { renderErrorOverlay } from "#/development/overlay";
import { collectHead } from "#/render-request/assets";
import { render as renderRequest, type Runtime } from "#/render-request/renderer";
import type { MightyRenderRequest, MightyRenderResult } from "#/types";

export type AstroData = {
  config: AstroConfig;
  server: ViteDevServer;
};

export async function render(
  data: AstroData,
  request: MightyRenderRequest,
  assetBase: string,
): Promise<MightyRenderResult> {
  try {
    const runtime = await loadDevelopmentRuntime(data, assetBase);
    return await renderRequest(request, runtime);
  } catch (error) {
    const hmr = data.config.vite.server?.hmr;
    const overlayEnabled = typeof hmr === "object" ? hmr.overlay !== false : hmr !== false;
    if (!overlayEnabled || request.partial) throw error;

    return {
      status: 500,
      content: renderErrorOverlay(
        error instanceof Error ? error : new Error(String(error)),
        assetBase,
      ),
    };
  }
}

async function loadDevelopmentRuntime(
  { config, server }: AstroData,
  assetBase: string,
): Promise<Runtime> {
  const assetUrl = (file: string) => `${assetBase}/${file.replace(/^\//, "")}`;
  const env = server.environments.ssr;
  if (!isRunnableDevEnvironment(env)) throw new Error("The SSR environment is not runnable");

  const { runner } = env;
  const { routes } = await runner.import<{ routes: RouteInfo[] }>("virtual:astro:routes");
  const { manifest } = await runner.import<{ manifest: SSRManifest }>("virtual:astro:manifest");
  return {
    manifest: { ...manifest, routes },
    async loadPage(component) {
      const page = await runner.import<{ default: AstroComponentFactory }>(
        fileURLToPath(new URL(component, config.root).href),
      );
      return page.default;
    },
    assets: async (route) => ({
      resolve: async (id) => assetUrl(await resolveDevModule(env, manifest.rootDir, id)),
      head: collectHead(route, assetUrl, {
        styles: await loadDevStyles(env, route.routeData.component),
        modules: ["/@vite/client"],
      }),
    }),
  };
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
  const resolved = await env.pluginContainer.resolveId(id);
  const file = resolved?.id ?? id;
  if (!resolved || !path.isAbsolute(file)) return `/@id/${file}`;
  const rootPath = fileURLToPath(root.href).replaceAll(path.sep, "/");
  if (file.startsWith(rootPath)) return file.slice(rootPath.length);
  return `/@fs/${file.replace(/^\//, "")}`;
}
