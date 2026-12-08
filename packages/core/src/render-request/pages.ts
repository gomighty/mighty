import path from "node:path";
import { fileURLToPath } from "node:url";

import type { RouteData } from "astro";

export type PageRoute = Pick<RouteData, "component" | "type" | "origin" | "params" | "prerender">;

/** Returns the pages directory relative to the project root, in the form Astro uses in `RouteData.component`. */
export function getPagesDir(root: URL, srcDir: URL): string {
  return path
    .relative(fileURLToPath(root), fileURLToPath(new URL("pages/", srcDir)))
    .split(path.sep)
    .join("/");
}

export function findPage<Route extends PageRoute>(
  routes: readonly Route[],
  pagesDir: string,
  pageName: string,
): Route | undefined {
  return routes.find((route) => getPageName(route, pagesDir) === pageName);
}

export function getPageName(route: PageRoute, pagesDir: string): string | undefined {
  const segments = getAstroPageSegments(route, pagesDir);
  if (!segments || route.params.length > 0 || segments.at(-1)?.includes(".")) {
    return undefined;
  }
  return segments.join(".");
}

export function findDottedPageFiles(routes: readonly PageRoute[], pagesDir: string): string[] {
  return routes
    .filter((route) => getAstroPageSegments(route, pagesDir)?.at(-1)?.includes("."))
    .map((route) => route.component);
}

function getAstroPageSegments(route: PageRoute, pagesDir: string): string[] | undefined {
  if (route.type !== "page" || route.origin !== "project" || !route.component.endsWith(".astro")) {
    return undefined;
  }
  const relativePath = path.posix.relative(pagesDir, route.component);
  if (relativePath.startsWith("../")) {
    return undefined;
  }
  return relativePath.slice(0, -".astro".length).split("/");
}
