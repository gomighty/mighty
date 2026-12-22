import { mkdir, rename } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

import type { IntegrationResolvedRoute } from "astro";

import { getPageName } from "#/render-request/pages";
import type { PageRegistry } from "#/types";

export async function buildPageRegistry(
  routes: IntegrationResolvedRoute[],
  assets: Map<string, URL[]>,
  { pagesDir, client, output }: { pagesDir: string; client: string; output: string },
): Promise<PageRegistry> {
  const pages: PageRegistry = Object.create(null);
  await Promise.all(
    routes.map(async (route) => {
      const name = getPageName({ ...route, component: route.entrypoint }, pagesDir);
      if (!name) return;
      if (!route.isPrerendered) {
        pages[name] = { kind: "onDemand" };
        return;
      }
      const files = assets.get(route.pattern);
      if (!files?.[0] || files.length !== 1)
        throw new Error(`Expected one built HTML file for ${name}`);
      const source = fileURLToPath(files[0].href);
      const file = path.posix.join(
        "__mighty__/pages",
        path.relative(client, source).split(path.sep).join("/"),
      );
      const target = path.join(output, "assets", file);
      await mkdir(path.dirname(target), { recursive: true });
      await rename(source, target);
      pages[name] = { kind: "prerendered", file };
    }),
  );
  return pages;
}
