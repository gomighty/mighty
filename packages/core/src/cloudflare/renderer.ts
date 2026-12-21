import { createApp } from "astro/app/entrypoint";
import { WorkerEntrypoint } from "cloudflare:workers";

import { dispatchAssetRequest } from "#/asset-request/handler";
import { createImageHandler } from "#/asset-request/image";
import { ASSET_MOUNT } from "#/asset-request/paths";
import { renderErrorOverlay } from "#/development/overlay";
import { createProductionRuntime } from "#/render-request/production";
import { render } from "#/render-request/renderer";
import type { MightyRenderRequest } from "#/types";

import type { AssetResult, RenderResult } from "./transport";

const { manifest } = createApp();
const dev = import.meta.env.DEV ? await import("./dev") : undefined;
const runtime = dev ? dev.createDevelopmentRuntime(manifest) : createProductionRuntime(manifest);
const handleImageRequest = await createImageHandler(manifest);

function toError(error: unknown): Error {
  return error instanceof Error ? error : new Error(String(error));
}

export default class Renderer extends WorkerEntrypoint {
  async render(request: MightyRenderRequest): Promise<RenderResult> {
    try {
      return await render(request, runtime);
    } catch (error) {
      const err = toError(error);
      if (dev && !request.partial && (await dev.getServerInfo()).overlay) {
        return { status: 500, content: renderErrorOverlay(err, ASSET_MOUNT) };
      }
      return err;
    }
  }

  resolveAssetRequest(request: Request): Promise<AssetResult> {
    return dispatchAssetRequest(request, {
      image: (asset) => handleImageRequest(asset, { cfContext: this.ctx }),
      development: dev?.viteAsset,
    }).catch(toError);
  }
}
