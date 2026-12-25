import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

import type { AstroConfig, AstroIntegration, IntegrationResolvedRoute } from "astro";

import { IMAGE_ROUTE } from "#/asset-request/paths";
import { indexBuildPages } from "#/pages";
import type { BuildMetadata } from "#/types";

import { buildPageRegistry } from "./page-registry.ts";

export function buildMetadata(
  getClientPrefix: (config: AstroConfig, clientDir: string) => string,
): AstroIntegration {
  let config: AstroConfig;
  let imageEndpoint: string;
  let routes: IntegrationResolvedRoute[];
  return {
    name: "mighty-build",
    hooks: {
      "astro:config:done": ({ config: resolved }) => {
        config = resolved;
        imageEndpoint = config.base.replace(/\/$/, "") + IMAGE_ROUTE;
      },
      "astro:routes:resolved": (event) => {
        routes = event.routes;
      },
      "astro:build:done": async ({ dir, assets }) => {
        const metadataDir = fileURLToPath(new URL("mighty/", config.outDir).href);
        await mkdir(metadataDir, { recursive: true });
        const pages = indexBuildPages(config, routes);
        const clientDir = fileURLToPath(dir.href);
        const registry = buildPageRegistry({
          pages,
          assets,
          clientDir,
          clientPrefix: getClientPrefix(config, clientDir),
        });
        const metadata: BuildMetadata = { pages: registry, imageEndpoint };
        await writeFile(path.join(metadataDir, "build.json"), JSON.stringify(metadata));
      },
    },
  };
}
