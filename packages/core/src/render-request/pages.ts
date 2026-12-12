import path from "node:path";
import { fileURLToPath } from "node:url";

import type { RouteData } from "astro";

export type PageRoute = Pick<RouteData, "component" | "type" | "origin" | "params" | "prerender">;

export function indexPages<Route extends PageRoute>(
  routes: readonly Route[],
  root: URL,
  srcDir: URL,
): ReadonlyMap<string, Route> {
  const pagesDir = path
    .relative(fileURLToPath(root), fileURLToPath(new URL("pages/", srcDir)))
    .split(path.sep)
    .join("/");

  const pages = new Map<string, Route>();
  for (const route of routes) {
    const pageName = getPageName(route, pagesDir);
    if (pageName && !pages.has(pageName)) {
      pages.set(pageName, route);
    }
  }
  return pages;
}

function getPageName(route: PageRoute, pagesDir: string): string | undefined {
  if (route.type !== "page" || route.origin !== "project" || route.params.length > 0) {
    return undefined;
  }
  const relativePath = path.posix.relative(pagesDir, route.component);
  const { dir, name, ext } = path.posix.parse(relativePath);
  if (ext !== ".astro" || name.includes(".") || relativePath.startsWith("../")) {
    return undefined;
  }
  return dir ? `${dir.replaceAll("/", ".")}.${name}` : name;
}
