import type { RouteData, RouteInfo, SSRManifest } from "astro";
import type { AstroComponentFactory } from "astro/runtime/server/index.js";

import type { MightyRenderRequest, MightyRenderResult } from "#/types";

import { indexPages } from "./pages";
import { renderPage } from "./renderPage";
import { resolveRenderRequest } from "./resolveRenderRequest";

export type Runtime = {
  manifest: SSRManifest;
  loadPage: (component: string) => Promise<AstroComponentFactory>;
  assets: (route: RouteInfo) => Promise<Parameters<typeof renderPage>[3]>;
  prerenderedPath?: (page: RouteData) => string;
};

export async function render(
  request: MightyRenderRequest,
  runtime: Runtime,
): Promise<MightyRenderResult> {
  const { manifest, loadPage, assets, prerenderedPath } = runtime;
  const pages = indexPages(manifest.routes, manifest.rootDir, manifest.srcDir);
  const resolved = resolveRenderRequest(request, pages);
  if (resolved.kind === "notFound") return resolved.response;

  if (resolved.kind === "prerendered" && prerenderedPath) {
    return { redirectTo: prerenderedPath(resolved.route.routeData) };
  }

  const page = await loadPage(resolved.route.routeData.component);
  return renderPage(resolved, page, manifest, await assets(resolved.route));
}
