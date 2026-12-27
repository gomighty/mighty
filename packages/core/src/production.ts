import { readFile } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";

import type { AstroInlineConfig, SSRManifest } from "astro";

import { createImageHandler } from "#src/asset-request/image";
import { IMAGE_ROUTE } from "#src/asset-request/paths";
import { indexPages } from "#src/render-request/pages";
import type * as RenderPageModule from "#src/render-request/renderPage";
import { resolveRenderRequest } from "#src/render-request/resolveRenderRequest";

import type { BuildMetadata, MightyRenderRequest, ProductionInstance } from "./types.ts";

export function createProductionInstance(config?: AstroInlineConfig): Promise<ProductionInstance>;
export async function createProductionInstance(config: AstroInlineConfig = {}) {
  const outDir = path.resolve(config.root ?? ".", config.outDir ?? "dist");
  const metadata = await readBuildMetadata(outDir);
  const pages = new Map(Object.entries(metadata.pages));
  const imagePath = metadata.base.replace(/\/$/, "") + IMAGE_ROUTE;
  let rendererPromise: ReturnType<typeof loadRenderer> | undefined;

  function getRenderer() {
    return (rendererPromise ??= loadRenderer(path.resolve(outDir, metadata.serverEntry)));
  }

  return {
    mode: "production" as const,
    stop: async () => {},
    async handleAssetRequest(request: Request) {
      if (request.method !== "GET" && request.method !== "HEAD") return undefined;
      if (new URL(request.url).pathname !== imagePath) return undefined;
      return (await getRenderer()).handleImage(request);
    },
    async render(request: MightyRenderRequest) {
      const page = resolveRenderRequest(request, pages);
      if (page.kind === "notFound") return page.response;
      if (page.kind === "prerendered") {
        const content = await readFile(path.resolve(outDir, page.file), "utf8");
        return { status: 200, content };
      }
      return (await getRenderer()).render(request);
    },
  };
}

async function readBuildMetadata(outDir: string): Promise<BuildMetadata> {
  const metadataPath = path.join(outDir, "mighty/build.json");
  const json = await readFile(metadataPath, "utf8").catch((cause: unknown) => {
    throw new Error(`Failed to read ${metadataPath}. Did you build your project?`, { cause });
  });
  return JSON.parse(json);
}

async function loadRenderer(entry: string) {
  const { manifest }: { manifest: SSRManifest } = await import(pathToFileURL(entry).href).catch(
    (cause: unknown) => {
      throw new Error(
        `Failed to load the Astro server entry at ${entry}. Did you build your project?`,
        { cause },
      );
    },
  );
  const routes = indexPages(manifest);
  let image: ReturnType<typeof createImageHandler> | undefined;
  let renderPageModule: typeof RenderPageModule | undefined;

  function assetUrl(file: string) {
    if (!file || file.startsWith("data:")) return file;
    let prefix = manifest.assetsPrefix;
    if (typeof prefix === "object") {
      const ext = path.posix.extname(new URL(file, "https://astro.build").pathname).slice(1);
      prefix = prefix[ext] || prefix.fallback;
    }
    return `${(prefix || manifest.base).replace(/\/$/, "")}/${file.replace(/^\//, "")}`;
  }

  async function resolveAsset(id: string) {
    const file = manifest.entryModules[id];
    if (file === undefined) throw new Error(`Unable to resolve [${id}]`);
    return assetUrl(file);
  }

  return {
    async handleImage(request: Request) {
      image ??= createImageHandler(manifest);
      return (await image)(request);
    },
    async render(request: MightyRenderRequest) {
      const route = routes.get(request.page)?.route;
      if (!route) throw new Error(`The build has no route for ${request.page}`);

      const { component } = route.routeData;
      const load = manifest.pageMap?.get(component);
      if (!load) throw new Error(`The build has no entry module for ${component}`);

      renderPageModule ??= await import("#src/render-request/renderPage");
      const { collectHead, renderPage } = renderPageModule;
      const page = await (await load()).page();
      return renderPage(
        { ...request, kind: "onDemand" },
        page.default,
        manifest,
        resolveAsset,
        collectHead(route, assetUrl),
      );
    },
  };
}
