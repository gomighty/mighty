import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

import type { AstroConfig, AstroIntegration, IntegrationResolvedRoute } from "astro";

import { indexBuildPages } from "#/pages";
import type { BuildMetadata } from "#/types";

import { buildPageRegistry } from "./page-registry.ts";

export function buildMetadata(): AstroIntegration {
  let config: AstroConfig;
  let routes: IntegrationResolvedRoute[];
  return {
    name: "mighty-build",
    hooks: {
      "astro:config:done": ({ config: resolved }) => {
        config = resolved;
      },
      "astro:routes:resolved": (event) => {
        routes = event.routes;
      },
      "astro:build:done": async ({ dir, assets }) => {
        const metadataDir = fileURLToPath(new URL("mighty/", config.outDir).href);
        await mkdir(metadataDir, { recursive: true });
        const metadata: BuildMetadata = {
          pages: buildPageRegistry({
            pages: indexBuildPages(config, routes),
            assets,
            clientDir: fileURLToPath(dir.href),
          }),
          base: config.base,
        };
        await writeFile(path.join(metadataDir, "build.json"), JSON.stringify(metadata));
      },
    },
  };
}
