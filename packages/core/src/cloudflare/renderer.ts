import { createApp } from "astro/app/entrypoint";
import { WorkerEntrypoint } from "cloudflare:workers";

import { handleAssetRequest } from "#/asset-request/handler";
import { createImageHandler } from "#/asset-request/image";
import { ASSET_MOUNT } from "#/asset-request/paths";
import { renderErrorOverlay } from "#/development/overlay";
import { createProductionRuntime } from "#/render-request/production";
import { render } from "#/render-request/renderer";
import type { MightyRenderRequest } from "#/types";

import { failure, type AssetReply, type Reply } from "./transport";

const { manifest } = createApp();
const dev = import.meta.env.DEV ? await import("./dev") : undefined;
const runtime = dev ? dev.createDevelopmentRuntime(manifest) : createProductionRuntime(manifest);
const handleImageRequest = await createImageHandler(manifest);

export default class Renderer extends WorkerEntrypoint {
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
        image: (asset) => handleImageRequest(asset, { cfContext: this.ctx }),
        development: dev?.viteAsset,
      });
      return { result };
    } catch (error) {
      return failure(error);
    }
  }
}
