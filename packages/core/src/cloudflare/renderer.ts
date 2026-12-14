import { createApp } from "astro/app/entrypoint";
import { WorkerEntrypoint } from "cloudflare:workers";

import { renderErrorOverlay } from "#/development/overlay";
import { ASSET_MOUNT, isDevAsset } from "#/development/paths";
import { createProductionRuntime } from "#/render-request/production";
import { render } from "#/render-request/renderer";
import type { MightyRenderRequest } from "#/types";

import type { Reply } from "./transport";

const { manifest } = createApp();
const dev = import.meta.env.DEV ? await import("./dev") : undefined;
const runtime = dev ? dev.createDevelopmentRuntime(manifest) : createProductionRuntime(manifest);
const prerendered = new Set<string>();
if (runtime.getPrerenderedPath) {
  for (const { routeData } of runtime.pages.values()) {
    if (routeData.prerender) prerendered.add(runtime.getPrerenderedPath(routeData));
  }
}

function isBuiltAsset(path: string) {
  return manifest.assets.has(path) || prerendered.has(path);
}

export default class Renderer extends WorkerEntrypoint<{ ASSETS: Fetcher }> {
  async render(request: MightyRenderRequest): Promise<Reply> {
    try {
      return { result: await render(request, runtime) };
    } catch (error) {
      const err = error instanceof Error ? error : new Error(String(error));
      if (dev && !request.partial && (await dev.getServerInfo()).overlay) {
        return { result: { status: 500, content: renderErrorOverlay(err, ASSET_MOUNT) } };
      }
      return { error: { name: err.name, message: err.message, stack: err.stack } };
    }
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    if (dev && isDevAsset(url.pathname)) return dev.fetchAsset(request, url);
    if (!import.meta.env.DEV && isBuiltAsset(url.pathname)) {
      return this.env.ASSETS.fetch(request);
    }
    return new Response(null, { status: 404 });
  }
}
