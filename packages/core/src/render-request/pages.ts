import path from "node:path";
import { fileURLToPath } from "node:url";

import type { RouteData } from "astro";

export type PageRoute = Pick<RouteData, "component" | "type" | "origin" | "params" | "prerender">;

export type PageIndex<Route extends PageRoute> = {
  find: (pageName: string) => Route | undefined;
  /** Page files whose own name contains a dot, which no Page name can reach. */
  dottedFiles: string[];
};

export function indexPages<Route extends PageRoute>(
  routes: readonly Route[],
  root: URL,
  srcDir: URL,
): PageIndex<Route> {
  const pagesDir = path
    .relative(fileURLToPath(root), fileURLToPath(new URL("pages/", srcDir)))
    .split(path.sep)
    .join("/");

  const pages = new Map<string, Route>();
  const dottedFiles: string[] = [];
  for (const route of routes) {
    const segments = getAstroPageSegments(route, pagesDir);
    if (!segments) continue;
    if (segments.at(-1)?.includes(".")) {
      dottedFiles.push(route.component);
    } else if (route.params.length === 0 && !pages.has(segments.join("."))) {
      pages.set(segments.join("."), route);
    }
  }

  return { find: (pageName) => pages.get(pageName), dottedFiles };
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
