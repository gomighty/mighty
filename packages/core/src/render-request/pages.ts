import path from "node:path";
import { fileURLToPath } from "node:url";

import type { RouteData, RouteInfo, SSRManifest } from "astro";

import type { PageKind } from "./resolveRenderRequest";

export type AstroPage = { kind: PageKind; route: RouteInfo };

export function indexPages(
  manifest: Pick<SSRManifest, "routes" | "rootDir" | "srcDir">,
): ReadonlyMap<string, AstroPage> {
  const { routes, rootDir, srcDir } = manifest;
  const pagesDir = pagesDirectory(rootDir, srcDir);
  const pages = new Map<string, AstroPage>();
  for (const route of routes) {
    const pageName = getPageName(route.routeData, pagesDir);
    if (pageName) {
      pages.set(pageName, { kind: route.routeData.prerender ? "prerendered" : "onDemand", route });
    }
  }
  return pages;
}

export function pagesDirectory(rootDir: URL, srcDir: URL): string {
  return path
    .relative(fileURLToPath(rootDir.href), fileURLToPath(new URL("pages/", srcDir).href))
    .split(path.sep)
    .join("/");
}

export function getPageName(
  route: Pick<RouteData, "type" | "origin" | "params" | "component">,
  pagesDir: string,
): string | undefined {
  if (route.type !== "page" || route.origin !== "project" || route.params.length > 0) {
    return undefined;
  }
  const relativePath = path.posix.relative(pagesDir, route.component);
  const { dir, name, ext } = path.posix.parse(relativePath);
  if (ext !== ".astro" || relativePath.startsWith("../")) {
    return undefined;
  }
  return path.posix.join(dir, name);
}
