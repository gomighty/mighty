import path from "node:path";
import { fileURLToPath } from "node:url";

import type {
  AstroConfig,
  IntegrationResolvedRoute,
  RouteData,
  RouteInfo,
  SSRManifest,
} from "astro";

import type { PageKind } from "#/types";

export type AstroPage = { kind: PageKind; route: RouteInfo };

export function indexPages(manifest: SSRManifest): ReadonlyMap<string, AstroPage> {
  const { routes, rootDir, srcDir } = manifest;
  const pagesDir = pagesDirectory(rootDir, srcDir);
  const pages = new Map<string, AstroPage>();
  for (const route of routes) {
    const name = getPageName(route.routeData, pagesDir);
    if (!name) continue;
    pages.set(name, { kind: route.routeData.prerender ? "prerendered" : "onDemand", route });
  }
  return pages;
}

export function indexBuildPages(
  config: AstroConfig,
  routes: readonly IntegrationResolvedRoute[],
): ReadonlyMap<string, IntegrationResolvedRoute> {
  const pagesDir = pagesDirectory(config.root, config.srcDir);
  const pages = new Map<string, IntegrationResolvedRoute>();
  for (const route of routes) {
    const name = getPageName(route, pagesDir);
    if (!name) continue;
    pages.set(name, route);
  }
  return pages;
}

function pagesDirectory(rootDir: URL, srcDir: URL): string {
  return path
    .relative(fileURLToPath(rootDir.href), fileURLToPath(new URL("pages/", srcDir).href))
    .split(path.sep)
    .join("/");
}

function getPageName(
  route: RouteData | IntegrationResolvedRoute,
  pagesDir: string,
): string | undefined {
  if (route.type !== "page" || route.origin !== "project" || route.params.length > 0) {
    return undefined;
  }
  const file = "component" in route ? route.component : route.entrypoint;
  const relativePath = path.posix.relative(pagesDir, file);
  const { dir, name, ext } = path.posix.parse(relativePath);
  if (ext !== ".astro" || relativePath.startsWith("../")) {
    return undefined;
  }
  return path.posix.join(dir, name);
}
