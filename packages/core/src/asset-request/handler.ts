import { handleImageRequest, type ImageRuntime } from "./image";
import { assetKind } from "./paths";

type Assets<DevAsset> = {
  image: ImageRuntime | (() => Promise<ImageRuntime>);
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
    const runtime = typeof assets.image === "function" ? await assets.image() : assets.image;
    return handleImageRequest(request, runtime);
  }
  return assets[kind]?.(request);
}
