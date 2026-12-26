import path from "node:path";
import { fileURLToPath } from "node:url";

import type { RouteData, RouteInfo, SSRManifest } from "astro";

const pageExtension = ".astro";

export function indexPages(
  manifest: Pick<SSRManifest, "routes" | "rootDir" | "srcDir">,
): ReadonlyMap<string, RouteInfo> {
  const { routes, rootDir, srcDir } = manifest;
  const pagesDir = path
    .relative(fileURLToPath(rootDir.href), fileURLToPath(new URL("pages/", srcDir).href))
    .split(path.sep)
    .join("/");
  const pagesPrefix = `${pagesDir || "."}/`;

  const pages = new Map<string, RouteInfo>();
  for (const route of routes) {
    const pageName = getPageName(route.routeData, pagesPrefix);
    if (pageName) {
      pages.set(pageName, route);
    }
  }
  return pages;
}

function getPageName(route: RouteData, pagesPrefix: string): string | undefined {
  if (route.type !== "page" || route.origin !== "project" || route.params.length > 0) {
    return undefined;
  }

  // Astro normally supplies a root-relative path. Leave dot segments, hidden
  // files and repeated separators to the full path handling below.
  const { component } = route;
  if (
    component.startsWith(pagesPrefix) &&
    component.endsWith(pageExtension) &&
    !component.includes("/.") &&
    !component.includes("//")
  ) {
    return component.slice(pagesPrefix.length, -pageExtension.length);
  }

  const relativePath = path.posix.relative(pagesPrefix, component);
  const { dir, name, ext } = path.posix.parse(relativePath);
  if (ext !== pageExtension || relativePath.startsWith("../")) {
    return undefined;
  }
  return path.posix.join(dir, name);
}
