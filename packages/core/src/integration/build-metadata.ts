import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

import type { AstroIntegration, IntegrationResolvedRoute } from "astro";

import { IMAGE_ROUTE } from "#/asset-request/paths";
import { pagesDirectory } from "#/render-request/pages";
import type { BuildMetadata } from "#/types";

import { buildPageRegistry } from "./page-registry.ts";

export function buildMetadata(): AstroIntegration {
  let imageEndpoint: string;
  let pagesDir: string;
  let output: string;
  let routes: IntegrationResolvedRoute[];
  return {
    name: "mighty-build",
    hooks: {
      "astro:config:done": ({ config }) => {
        imageEndpoint = config.base.replace(/\/$/, "") + IMAGE_ROUTE;
        pagesDir = pagesDirectory(config.root, config.srcDir);
        output = fileURLToPath(new URL("mighty/", config.outDir).href);
      },
      "astro:routes:resolved": (event) => {
        routes = event.routes;
      },
      "astro:build:done": async ({ dir, assets }) => {
        await mkdir(output, { recursive: true });
        const pages = await buildPageRegistry(routes, assets, {
          pagesDir,
          client: fileURLToPath(dir.href),
          output,
        });
        const metadata: BuildMetadata = { pages, imageEndpoint };
        await writeFile(path.join(output, "build.json"), JSON.stringify(metadata, null, 2));
      },
    },
  };
}
