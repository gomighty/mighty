import { mkdir, rename } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

import type { IntegrationResolvedRoute } from "astro";

import type { PageRegistry } from "#/types";

type PageRegistryOptions = {
  pages: ReadonlyMap<string, IntegrationResolvedRoute>;
  assets: ReadonlyMap<string, URL[]>;
  clientDir: string;
  backendAssetsDir: string;
};

export async function buildPageRegistry({
  pages,
  assets,
  clientDir,
  backendAssetsDir,
}: PageRegistryOptions): Promise<PageRegistry> {
  const registry: PageRegistry = Object.create(null);
  await Promise.all(
    Array.from(pages, async ([name, route]) => {
      if (!route.isPrerendered) {
        registry[name] = { kind: "onDemand" };
        return;
      }
      const files = assets.get(route.pattern);
      if (!files?.[0] || files.length !== 1)
        throw new Error(`Expected one built HTML file for ${name}`);
      const source = fileURLToPath(files[0].href);
      const file = path.posix.join(
        "__mighty__/pages",
        path.relative(clientDir, source).split(path.sep).join("/"),
      );
      const target = path.join(backendAssetsDir, file);
      await mkdir(path.dirname(target), { recursive: true });
      await rename(source, target);
      registry[name] = { kind: "prerendered", file };
    }),
  );
  return registry;
}
