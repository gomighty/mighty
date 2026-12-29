import path from "node:path";
import { fileURLToPath } from "node:url";

import type { RouteInfo, SSRManifest } from "astro";
import type { AstroComponentFactory } from "astro/runtime/server/index.js";
import type * as DevCSS from "virtual:astro:dev-css-all";
import { isRunnableDevEnvironment, type RunnableDevEnvironment, type ViteDevServer } from "vite";

import { ASSET_MOUNT } from "#/asset-request/paths";
import { collectHead } from "#/render-request/head";
import { indexPages } from "#/render-request/pages";
import { renderPage } from "#/render-request/renderPage";
import {
  MightyPageNotFoundError,
  resolveRenderRequest,
} from "#/render-request/resolveRenderRequest";
import type { MightyRenderRequest, MightyRenderResult } from "#/types";

import { renderErrorOverlay } from "./overlay.ts";

export async function render(
  server: ViteDevServer,
  request: MightyRenderRequest,
): Promise<MightyRenderResult> {
  const assetBase = (server.config.server.origin ?? "") + ASSET_MOUNT;
  try {
    const { env, manifest } = await loadSsr(server);
    const { runner } = env;
    const { routes } = await runner.import<{ routes: RouteInfo[] }>("virtual:astro:routes");
    const resolved = resolveRenderRequest(request, indexPages({ ...manifest, routes }));

    const { route } = resolved;
    const page = await runner.import<{ default: AstroComponentFactory }>(
      fileURLToPath(new URL(route.routeData.component, manifest.rootDir).href),
    );
    const { devCSSMap } = await runner.import<typeof DevCSS>("virtual:astro:dev-css-all");
    const assetUrl = (file: string) => `${assetBase}/${file.replace(/^\//, "")}`;
    const styles = await devCSSMap.get(route.routeData.component)?.();
    return await renderPage(
      { ...request, kind: resolved.kind },
      page.default,
      manifest,
      async (id) => assetUrl(await resolveDevModule(env, manifest.rootDir, id)),
      collectHead(route, assetUrl, styles?.css ?? []),
    );
  } catch (error) {
    if (error instanceof MightyPageNotFoundError) throw error;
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

async function resolveDevModule(env: RunnableDevEnvironment, root: URL, id: string) {
  const resolved = await env.pluginContainer.resolveId(id);
  const file = resolved?.id ?? id;
  if (!resolved || !path.isAbsolute(file)) return `/@id/${file}`;
  const rootPath = fileURLToPath(root.href).replaceAll(path.sep, "/");
  if (file.startsWith(rootPath)) return file.slice(rootPath.length);
  return `/@fs/${file.replace(/^\//, "")}`;
}
