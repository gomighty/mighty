import type { RouteInfo, SSRManifest } from "astro";
import type { AstroComponentFactory } from "astro/runtime/server/index.js";

import type { MightyRenderRequest, MightyRenderResult } from "#/types";

import { indexPages } from "./pages";
import { renderPage } from "./renderPage";
import { resolveRenderRequest } from "./resolveRenderRequest";

export type Runtime = {
  manifest: SSRManifest;
  loadPage: (component: string) => Promise<AstroComponentFactory>;
  assets: (route: RouteInfo) => Promise<Parameters<typeof renderPage>[3]>;
  prerenderedPaths?: Record<string, string>;
};

export async function render(
  request: MightyRenderRequest,
  runtime: Runtime,
): Promise<MightyRenderResult> {
  const { manifest, loadPage, assets, prerenderedPaths } = runtime;
  const pages = indexPages(manifest.routes, manifest.rootDir, manifest.srcDir);
  const resolved = resolveRenderRequest(request, pages);
  if (resolved.kind === "notFound") return resolved.response;

  const { route, component } = resolved.route.routeData;
  if (resolved.kind === "prerendered" && prerenderedPaths) {
    const file = prerenderedPaths[route];
    if (!file) throw new Error(`The build has no output file for ${component}`);
    return { redirectTo: prerenderedPath(manifest, file) };
  }

  const page = await loadPage(component);
  return renderPage(resolved, page, manifest, await assets(resolved.route));
}

export function prerenderedPath(manifest: SSRManifest, file: string): string {
  return `${manifest.base.replace(/\/$/, "")}/${file}`;
}
