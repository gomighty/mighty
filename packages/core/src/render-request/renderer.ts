import type { RouteInfo, SSRManifest } from "astro";
import type { AstroComponentFactory } from "astro/runtime/server/index.js";

import type { AstroPage } from "#/pages";
import type { MightyRenderRequest, MightyRenderResult } from "#/types";

import { renderPage } from "./renderPage";
import { resolveRenderRequest } from "./resolveRenderRequest";

export type Runtime = {
  manifest: SSRManifest;
  pages: ReadonlyMap<string, AstroPage>;
  loadPage: (component: string) => Promise<AstroComponentFactory>;
  resolveAsset: (id: string) => Promise<string>;
  getHeadTags: (route: RouteInfo) => Promise<string[]>;
};

export async function render(
  request: MightyRenderRequest,
  runtime: Runtime,
): Promise<MightyRenderResult> {
  const resolved = resolveRenderRequest(request, runtime.pages);
  if (resolved.kind === "notFound") return resolved.response;

  const page = await runtime.loadPage(resolved.route.routeData.component);
  const headTags = await runtime.getHeadTags(resolved.route);
  return renderPage(
    { ...request, kind: resolved.kind },
    page,
    runtime.manifest,
    runtime.resolveAsset,
    headTags,
  );
}
