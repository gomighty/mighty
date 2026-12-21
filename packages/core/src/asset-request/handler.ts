import { IMAGE_ROUTE, isDevAsset } from "./paths";

type AssetHandler = (request: Request) => Promise<Response | undefined>;
type AssetHandlers<DevAsset> = {
  image: AssetHandler;
  development?: (request: Request) => Promise<DevAsset>;
  file?: AssetHandler;
};

export async function handleAssetRequest<DevAsset = never>(
  request: Request,
  handlers: AssetHandlers<DevAsset>,
): Promise<Response | DevAsset | undefined> {
  if (request.method !== "GET" && request.method !== "HEAD") return undefined;
  const { pathname } = new URL(request.url);
  if (pathname.endsWith(IMAGE_ROUTE)) return handlers.image(request);
  if (isDevAsset(pathname)) return handlers.development?.(request);
  if (/\.[^/]+$/.test(pathname)) return handlers.file?.(request);
  return undefined;
}
