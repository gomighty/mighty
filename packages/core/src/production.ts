import { readFile } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";

import type { AstroInlineConfig, SSRManifest } from "astro";

import { createImageHandler } from "#/asset-request/image";
import { IMAGE_ROUTE } from "#/asset-request/paths";
import { indexPages } from "#/render-request/pages";
import type * as Renderer from "#/render-request/renderPage";
import { resolveRenderRequest } from "#/render-request/resolveRenderRequest";

import type { BuildMetadata, MightyRenderRequest, ProductionInstance } from "./types.ts";

export function createProductionInstance(config?: AstroInlineConfig): Promise<ProductionInstance>;
export async function createProductionInstance(config: AstroInlineConfig = {}) {
  const outDir = path.resolve(config.root ?? ".", config.outDir ?? "dist");
  const metadataPath = path.join(outDir, "mighty/build.json");
  const json = await readFile(metadataPath, "utf8").catch((cause: unknown) => {
    throw new Error(`Failed to read ${metadataPath}. Did you build your project?`, { cause });
  });
  const metadata: BuildMetadata = JSON.parse(json);
  const pages = new Map(Object.entries(metadata.pages));
  const imagePath = metadata.base.replace(/\/$/, "") + IMAGE_ROUTE;
  let build: ReturnType<typeof loadBuild> | undefined;
  let image: ReturnType<typeof createImageHandler> | undefined;
  let renderer: typeof Renderer | undefined;

  function getBuild() {
    return (build ??= loadBuild(path.resolve(outDir, metadata.serverEntry)));
  }

  return {
    mode: "production" as const,
    stop: async () => {},
    async handleAssetRequest(request: Request) {
      if (request.method !== "GET" && request.method !== "HEAD") return undefined;
      if (new URL(request.url).pathname !== imagePath) return undefined;
      image ??= getBuild().then(({ manifest }) => createImageHandler(manifest));
      return (await image)(request);
    },
    async render(request: MightyRenderRequest) {
      const resolved = resolveRenderRequest(request, pages);
      if (resolved.kind === "notFound") return resolved.response;
      if (resolved.kind === "prerendered") {
        const content = await readFile(path.resolve(outDir, resolved.file), "utf8");
        return { status: 200, content };
      }

      const { manifest, routes, assetUrl } = await getBuild();
      const pageEntry = routes.get(request.page);
      if (!pageEntry) throw new Error(`The build has no route for ${request.page}`);
      const { route } = pageEntry;
      renderer ??= await import("#/render-request/renderPage");
      const { collectHead, renderPage } = renderer;
      const { component } = route.routeData;
      const load = manifest.pageMap?.get(component);
      if (!load) throw new Error(`The build has no entry module for ${component}`);
      const page = await (await load()).page();
      return renderPage(
        { ...request, kind: resolved.kind },
        page.default,
        manifest,
        async (id) => {
          const file = manifest.entryModules[id];
          if (file === undefined) throw new Error(`Unable to resolve [${id}]`);
          return assetUrl(file);
        },
        collectHead(route, assetUrl),
      );
    },
  };
}

async function loadBuild(entry: string) {
  const { manifest }: { manifest: SSRManifest } = await import(pathToFileURL(entry).href).catch(
    (cause: unknown) => {
      throw new Error(
        `Failed to load the Astro server entry at ${entry}. Did you build your project?`,
        { cause },
      );
    },
  );
  function assetUrl(file: string) {
    if (!file || file.startsWith("data:")) return file;
    let prefix = manifest.assetsPrefix;
    if (typeof prefix === "object") {
      const ext = path.posix.extname(new URL(file, "https://astro.build").pathname).slice(1);
      prefix = prefix[ext] || prefix.fallback;
    }
    return `${(prefix || manifest.base).replace(/\/$/, "")}/${file.replace(/^\//, "")}`;
  }

  return { manifest, routes: indexPages(manifest), assetUrl };
}
