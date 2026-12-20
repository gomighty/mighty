import path from "node:path";
import { fileURLToPath } from "node:url";

import type { RouteData, RouteInfo, SSRManifest } from "astro";

export function indexPages(
  manifest: Pick<SSRManifest, "routes" | "rootDir" | "srcDir">,
): ReadonlyMap<string, RouteInfo> {
  const { routes, rootDir, srcDir } = manifest;
  const pagesDir = path
    .relative(fileURLToPath(rootDir.href), fileURLToPath(new URL("pages/", srcDir).href))
    .split(path.sep)
    .join("/");

  const pages = new Map<string, RouteInfo>();
  for (const route of routes) {
    const pageName = getPageName(route.routeData, pagesDir);
    if (pageName) {
      pages.set(pageName, route);
    }
  }
  return pages;
}

function getPageName(route: RouteData, pagesDir: string): string | undefined {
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
