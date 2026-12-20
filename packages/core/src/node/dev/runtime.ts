import path from "node:path";
import { fileURLToPath } from "node:url";

import type { RouteInfo, SSRManifest } from "astro";
import type { AstroComponentFactory } from "astro/runtime/server/index.js";
import type * as DevCSS from "virtual:astro:dev-css-all";
import { isRunnableDevEnvironment, type RunnableDevEnvironment, type ViteDevServer } from "vite";

import { collectDevHead } from "#/development/head";
import { renderErrorOverlay } from "#/development/overlay";
import { indexPages } from "#/render-request/pages";
import { render as renderRequest, type Runtime } from "#/render-request/renderer";
import type { MightyRenderRequest, MightyRenderResult } from "#/types";

export async function render(
  server: ViteDevServer,
  request: MightyRenderRequest,
  assetBase: string,
): Promise<MightyRenderResult> {
  try {
    const runtime = await loadDevelopmentRuntime(server, assetBase);
    return await renderRequest(request, runtime);
  } catch (error) {
    const hmr = server.config.server.hmr;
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

export async function loadSsr(server: ViteDevServer): Promise<{
  env: RunnableDevEnvironment;
  manifest: SSRManifest;
}> {
  const env = server.environments.ssr;
  if (!isRunnableDevEnvironment(env)) throw new Error("The SSR environment is not runnable");
  const { manifest } = await env.runner.import<{ manifest: SSRManifest }>("virtual:astro:manifest");
  return { env, manifest };
}

async function loadDevelopmentRuntime(server: ViteDevServer, assetBase: string): Promise<Runtime> {
  const assetUrl = (file: string) => `${assetBase}/${file.replace(/^\//, "")}`;
  const { env, manifest } = await loadSsr(server);
  const { runner } = env;
  const { routes } = await runner.import<{ routes: RouteInfo[] }>("virtual:astro:routes");
  return {
    manifest,
    pages: indexPages({ ...manifest, routes }),
    async loadPage(component) {
      const page = await runner.import<{ default: AstroComponentFactory }>(
        fileURLToPath(new URL(component, manifest.rootDir).href),
      );
      return page.default;
    },
    async resolveAsset(id) {
      return assetUrl(await resolveDevModule(env, manifest.rootDir, id));
    },
    async getHeadTags(route) {
      const { devCSSMap } = await runner.import<typeof DevCSS>("virtual:astro:dev-css-all");
      return collectDevHead(route, assetUrl, devCSSMap);
    },
  };
}

async function resolveDevModule(env: RunnableDevEnvironment, root: URL, id: string) {
  const resolved = await env.pluginContainer.resolveId(id);
  const file = resolved?.id ?? id;
  if (!resolved || !path.isAbsolute(file)) return `/@id/${file}`;
  const rootPath = fileURLToPath(root.href).replaceAll(path.sep, "/");
  if (file.startsWith(rootPath)) return file.slice(rootPath.length);
  return `/@fs/${file.replace(/^\//, "")}`;
}
