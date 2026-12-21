import { IMAGE_ROUTE, isDevAsset } from "./paths";

type AssetHandlers<DevAsset> = {
  image: (request: Request) => Promise<Response | undefined>;
  development?: (request: Request) => Promise<DevAsset>;
};

export async function handleAssetRequest<DevAsset = never>(
  request: Request,
  handlers: AssetHandlers<DevAsset>,
): Promise<Response | DevAsset | undefined> {
  if (request.method !== "GET" && request.method !== "HEAD") return undefined;
  const { pathname } = new URL(request.url);
  if (pathname.endsWith(IMAGE_ROUTE)) return handlers.image(request);
  if (handlers.development && isDevAsset(pathname)) return handlers.development(request);
  return undefined;
}
