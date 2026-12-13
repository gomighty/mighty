import path from "node:path";

import type { AstroInlineConfig, SSRManifest } from "astro";

import { collectHead } from "#/render-request/assets";
import { indexPages } from "#/render-request/pages";
import { renderPage } from "#/render-request/renderPage";
import { resolveRenderRequest } from "#/render-request/resolveRenderRequest";
import type { MightyRenderRequest, MightyRenderResult } from "#/types";
import { PRERENDERED_PAGES_FILE, SERVER_ENTRY_FILE } from "#/utils/moduleIds";

type ProductionServer = {
  mode: "production";
  stop: () => Promise<void>;
  render: (request: MightyRenderRequest) => Promise<Exclude<MightyRenderResult, { status: 500 }>>;
};

export async function createProductionServer(
  config: AstroInlineConfig = {},
): Promise<ProductionServer> {
  const buildServerPath = path.resolve(
    config.root ?? ".",
    config.outDir ?? "dist",
    config.build?.server ?? "server",
  );
  const manifest = await loadManifest(buildServerPath);
  const prerenderedPages: Record<string, string> = await import(
    path.join(buildServerPath, PRERENDERED_PAGES_FILE)
  ).then((module) => module.default);
  const pages = indexPages(manifest.routes, manifest.rootDir, manifest.srcDir);

  function assetUrl(file: string) {
    if (!file || file.startsWith("data:")) return file;
    let prefix = manifest.assetsPrefix;
    if (typeof prefix === "object") {
      const ext = path.posix.extname(new URL(file, "https://astro.build").pathname).slice(1);
      prefix = prefix[ext] || prefix.fallback;
    }
    return `${(prefix || manifest.base).replace(/\/$/, "")}/${file.replace(/^\//, "")}`;
  }

  async function resolve(id: string) {
    const file = manifest.entryModules[id];
    if (file === undefined) throw new Error(`Unable to resolve [${id}]`);
    return assetUrl(file);
  }

  return {
    mode: "production",
    stop: async () => {},
    render: async (request) => {
      const resolved = resolveRenderRequest(request, pages);
      if (resolved.kind === "notFound") return resolved.response;
      const { route, component } = resolved.route.routeData;
      if (resolved.kind === "prerendered") {
        const outputFile = prerenderedPages[route];
        if (!outputFile) throw new Error(`The build has no output file for ${component}`);
        return { redirectTo: `${manifest.base.replace(/\/$/, "")}/${outputFile}` };
      }

      const load = manifest.pageMap?.get(component);
      if (!load) throw new Error(`The build has no entry module for ${component}`);
      const page = await (await load()).page();
      const head = collectHead(resolved.route, assetUrl);
      return renderPage(resolved, page.default, manifest, { resolve, head });
    },
  };
}

async function loadManifest(buildServerPath: string): Promise<SSRManifest> {
  try {
    const entry = await import(path.join(buildServerPath, SERVER_ENTRY_FILE));
    return entry.manifest;
  } catch (cause) {
    throw new Error("Failed to load manifest file and/or renderers. Did you build your project?", {
      cause,
    });
  }
}
