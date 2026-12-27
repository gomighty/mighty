import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

import type { AstroConfig, AstroIntegration, IntegrationResolvedRoute } from "astro";

import { IMAGE_ROUTE } from "#src/asset-request/paths";
import { getPageName, pagesDirectory } from "#src/render-request/pages";
import type { BuildMetadata, BuildPage } from "#src/types";

export default function mighty(): AstroIntegration {
  let resolved: AstroConfig;
  let routes: IntegrationResolvedRoute[];
  return {
    name: "mighty",
    hooks: {
      "astro:config:setup": ({ command, config, updateConfig }) => {
        updateConfig({
          publicDir: new URL(".astro/.unused-public-dir-for-mighty/", config.root),
          image: {
            endpoint: {
              route: IMAGE_ROUTE,
              entrypoint:
                config.image.endpoint.entrypoint ??
                (command === "build" ? "astro/assets/endpoint/node" : undefined),
            },
          },
        });
      },
      "astro:config:done": ({ config, setAdapter }) => {
        resolved = config;
        setAdapter({
          name: "mighty",
          entrypointResolution: "auto",
          serverEntrypoint: "virtual:astro:manifest",
          supportedAstroFeatures: {
            serverOutput: "stable",
            sharpImageService: "stable",
            hybridOutput: "stable",
          },
        });
      },
      "astro:routes:resolved": (event) => {
        routes = event.routes;
      },
      "astro:build:done": async ({ assets }) => {
        const outDir = fileURLToPath(resolved.outDir);
        const pagesDir = pagesDirectory(resolved.root, resolved.srcDir);
        const buildRelativePath = (file: string) =>
          path.relative(outDir, file).split(path.sep).join("/");
        const pages: Record<string, BuildPage> = {};
        for (const route of routes) {
          const name = getPageName(route, pagesDir);
          if (!name) continue;
          if (!route.isPrerendered) {
            pages[name] = { kind: "onDemand" };
            continue;
          }
          const files = assets.get(route.pattern);
          if (!files?.[0] || files.length !== 1) {
            throw new Error(`Expected one built HTML file for ${name}`);
          }
          pages[name] = { kind: "prerendered", file: buildRelativePath(fileURLToPath(files[0])) };
        }
        const metadata: BuildMetadata = {
          base: resolved.base,
          serverEntry: buildRelativePath(
            path.join(fileURLToPath(resolved.build.server), resolved.build.serverEntry),
          ),
          pages,
        };
        const dir = path.join(outDir, "mighty");
        await mkdir(dir, { recursive: true });
        await writeFile(path.join(dir, "build.json"), JSON.stringify(metadata));
      },
    },
  };
}
