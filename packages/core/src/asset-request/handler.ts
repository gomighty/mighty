import type { SSRManifest } from "astro";

import { handleImageRequest } from "./image";
import { assetKind } from "./paths";

type Assets<DevAsset> = {
  manifest: SSRManifest | (() => Promise<SSRManifest>);
  locals?: App.Locals;
  development?: (request: Request) => Promise<DevAsset>;
  file?: (request: Request) => Promise<Response | undefined>;
};

export async function handleAssetRequest<DevAsset = never>(
  request: Request,
  assets: Assets<DevAsset>,
): Promise<Response | DevAsset | undefined> {
  const kind = assetKind(request);
  if (!kind) return undefined;
  if (kind === "image") {
    const manifest =
      typeof assets.manifest === "function" ? await assets.manifest() : assets.manifest;
    return handleImageRequest(request, manifest, assets.locals);
  }
  return assets[kind]?.(request);
}
