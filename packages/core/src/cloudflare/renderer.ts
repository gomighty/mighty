import { createApp } from "astro/app/entrypoint";
import { WorkerEntrypoint } from "cloudflare:workers";

import { handleAssetRequest } from "#/asset-request/handler";
import { handleImageRequest } from "#/asset-request/image";
import { ASSET_MOUNT } from "#/asset-request/paths";
import { renderErrorOverlay } from "#/development/overlay";
import { createProductionRuntime } from "#/render-request/production";
import { render } from "#/render-request/renderer";
import type { MightyRenderRequest } from "#/types";

import { failure, type AssetReply, type Reply } from "./transport";

const { manifest } = createApp();
const dev = import.meta.env.DEV ? await import("./dev") : undefined;
const runtime = dev ? dev.createDevelopmentRuntime(manifest) : createProductionRuntime(manifest);
const prerendered = new Set<string>();
if (runtime.getPrerenderedPath) {
  for (const { routeData } of runtime.pages.values()) {
    if (routeData.prerender) prerendered.add(runtime.getPrerenderedPath(routeData));
  }
}

const assetDirectory = `${manifest.base.replace(/\/$/, "")}/${manifest.assetsDir}/`;

async function serveFile(request: Request, assets: Fetcher) {
  const { pathname } = new URL(request.url);
  if (manifest.assets.has(pathname) || prerendered.has(pathname)) return assets.fetch(request);
  // Astro generates prerendered image variants after it writes the asset manifest.
  if (!pathname.startsWith(assetDirectory)) return undefined;
  const response = await assets.fetch(request);
  return response.status === 404 ? undefined : response;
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
      return failure(err);
    }
  }

  async handleAssetRequest(request: Request): Promise<AssetReply> {
    try {
      const result = await handleAssetRequest(request, {
        image: (asset) => handleImageRequest(asset, manifest, { cfContext: this.ctx }),
        development: dev?.viteAsset,
        file: dev ? undefined : (asset) => serveFile(asset, this.env.ASSETS),
      });
      return { result };
    } catch (error) {
      return failure(error);
    }
  }
}
