import path from "node:path";
import { pathToFileURL } from "node:url";

import type { AstroInlineConfig, RouteData, SSRManifest } from "astro";

import { createImageHandler } from "#/asset-request/image";
import { indexPages } from "#/render-request/pages";
import type * as Renderer from "#/render-request/renderPage";
import { resolveRenderRequest } from "#/render-request/resolveRenderRequest";

import type { MightyRenderRequest, ProductionInstance } from "./types.ts";

const statusPages = new Set(["/404", "/500", "/3xx"]);

export function createProductionInstance(config?: AstroInlineConfig): Promise<ProductionInstance>;
export async function createProductionInstance(config: AstroInlineConfig = {}) {
  const entry = path.resolve(
    config.root ?? ".",
    config.outDir ?? "dist",
    config.build?.server ?? "server",
    config.build?.serverEntry ?? "entry.mjs",
  );
  const { manifest }: { manifest: SSRManifest } = await import(pathToFileURL(entry).href).catch(
    (cause: unknown) => {
      throw new Error(
        `Failed to load the Astro server entry at ${entry}. Did you build your project?`,
        { cause },
      );
    },
  );
  const pages = indexPages(manifest);
  const image = await createImageHandler(manifest);
  let renderer: typeof Renderer | undefined;

  function assetUrl(file: string) {
    if (!file || file.startsWith("data:")) return file;
    let prefix = manifest.assetsPrefix;
    if (typeof prefix === "object") {
      const ext = path.posix.extname(new URL(file, "https://astro.build").pathname).slice(1);
      prefix = prefix[ext] || prefix.fallback;
    }
    return `${(prefix || manifest.base).replace(/\/$/, "")}/${file.replace(/^\//, "")}`;
  }

  return {
    mode: "production" as const,
    stop: async () => {},
    async handleAssetRequest(request: Request) {
      if (request.method !== "GET" && request.method !== "HEAD") return undefined;
      return image(request);
    },
    async render(request: MightyRenderRequest) {
      const resolved = resolveRenderRequest(request, pages);
      if (resolved.kind === "notFound") return resolved.response;
      const { route } = resolved;
      if (resolved.kind === "prerendered") {
        return { redirectTo: getPrerenderedPath(route.routeData, manifest) };
      }

      renderer ??= await import("#/render-request/renderPage");
      const { collectHead, renderPage } = renderer;
      const { component } = route.routeData;
      const load = manifest.pageMap?.get(component);
      if (!load) throw new Error(`The build has no entry module for ${component}`);
      const page = await (await load()).page();
      return renderPage(
        resolved,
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

function getPrerenderedPath(page: RouteData, manifest: SSRManifest) {
  if (page.pathname === undefined) throw new Error(`Missing pathname for ${page.component}`);
  const base = manifest.base.replace(/\/$/, "");
  const pathname = encodeURI(page.pathname.replace(/\/$/, ""));
  if (!pathname) return `${base}/index.html`;

  const useIndex =
    manifest.buildFormat === "preserve"
      ? page.isIndex
      : manifest.buildFormat === "directory" && !statusPages.has(pathname);
  return `${base}${pathname}${useIndex ? "/index.html" : ".html"}`;
}
