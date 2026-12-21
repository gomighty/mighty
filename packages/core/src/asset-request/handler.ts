import { IMAGE_ROUTE, isDevAsset } from "./paths";

export type AssetHandlers<DevAsset> = {
  image: (request: Request) => Promise<Response | undefined>;
  development?: (request: Request) => Promise<DevAsset>;
};

export async function dispatchAssetRequest<DevAsset = never>(
  request: Request,
  handlers: AssetHandlers<DevAsset>,
): Promise<Response | DevAsset | undefined> {
  const { pathname } = new URL(request.url);
  if (pathname.endsWith(IMAGE_ROUTE)) return handlers.image(request);
  if (handlers.development && isDevAsset(pathname)) return handlers.development(request);
  return undefined;
}
