import { existsSync } from "node:fs";
import { cp, mkdir, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

import type { AstroConfig, AstroIntegration, IntegrationResolvedRoute } from "astro";

import { IMAGE_ROUTE } from "#/asset-request/paths";
import { getPageName, pagesDirectory } from "#/render-request/pages";
import type { PageRegistry } from "#/render-request/resolveRenderRequest";

export function unusedPublicDir(root: URL): URL {
  return new URL(".astro/.unused-public-dir-for-mighty/", root);
}

export function pageRegistry(platform: "node" | "cloudflare"): AstroIntegration {
  let config: AstroConfig;
  let routes: IntegrationResolvedRoute[];
  return {
    name: "mighty-pages",
    hooks: {
      "astro:config:done": ({ config: resolved }) => {
        config = resolved;
      },
      "astro:routes:resolved": (event) => {
        routes = event.routes;
      },
      "astro:build:done": async ({ dir, assets }) => {
        const output = fileURLToPath(new URL("mighty/", config.outDir).href);
        const client = fileURLToPath(dir.href);
        const base = config.base.replace(/\/$/, "");
        const pagesDir = pagesDirectory(config.root, config.srcDir);
        const registry: PageRegistry = {
          imageEndpoint: base + IMAGE_ROUTE,
          pages: Object.create(null),
        };
        await mkdir(output, { recursive: true });
        await Promise.all(
          routes.map(async (route) => {
            const name = getPageName({ ...route, component: route.entrypoint }, pagesDir);
            if (!name) return;
            if (!route.isPrerendered) {
              registry.pages[name] = { kind: "onDemand" };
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
            registry.pages[name] = { kind: "prerendered", file };
          }),
        );
        if (platform === "cloudflare") {
          const prefix = path.posix.join(base, config.build.assets);
          if (prefix.split("/").includes("__mighty__"))
            throw new Error("Public assets overlap Mighty pages");
          const directory = path.join(client, config.build.assets);
          if (existsSync(directory)) {
            await cp(directory, path.join(output, "assets", prefix), { recursive: true });
          }
        }
        await writeFile(path.join(output, "pages.json"), JSON.stringify(registry, null, 2));
      },
    },
  };
}
