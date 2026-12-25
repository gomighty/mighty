import path from "node:path";
import { fileURLToPath } from "node:url";

import type { IntegrationResolvedRoute } from "astro";

import type { PageRegistry } from "#/types";

type PageRegistryOptions = {
  pages: ReadonlyMap<string, IntegrationResolvedRoute>;
  assets: ReadonlyMap<string, URL[]>;
  clientDir: string;
  clientPrefix: string;
};

export function buildPageRegistry({
  pages,
  assets,
  clientDir,
  clientPrefix,
}: PageRegistryOptions): PageRegistry {
  const registry: PageRegistry = Object.create(null);
  for (const [name, route] of pages) {
    if (!route.isPrerendered) {
      registry[name] = { kind: "onDemand" };
      continue;
    }
    const files = assets.get(route.pattern);
    if (!files?.[0] || files.length !== 1) {
      throw new Error(`Expected one built HTML file for ${name}`);
    }
    const relative = path.relative(clientDir, fileURLToPath(files[0].href));
    const file = path.join(clientPrefix, relative).split(path.sep).join("/");
    registry[name] = { kind: "prerendered", file };
  }
  return registry;
}
