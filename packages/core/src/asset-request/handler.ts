import { IMAGE_ROUTE, isDevAsset } from "./paths";

type AssetHandler = (request: Request) => Promise<Response | undefined>;
type AssetHandlers<DevAsset> = {
  image: AssetHandler;
  development?: (request: Request) => Promise<DevAsset>;
  file?: AssetHandler;
};

export async function handleAssetRequest<DevAsset = never>(
  request: Request,
  handlers: AssetHandlers<DevAsset> | AssetHandler,
): Promise<Response | DevAsset | undefined> {
  if (request.method !== "GET" && request.method !== "HEAD") return undefined;
  const { pathname } = new URL(request.url);
  let kind: keyof AssetHandlers<DevAsset>;
  if (pathname.endsWith(IMAGE_ROUTE)) kind = "image";
  else if (isDevAsset(pathname)) kind = "development";
  else if (/\.[^/]+$/.test(pathname)) kind = "file";
  else return undefined;

  const handle = typeof handlers === "function" ? handlers : handlers[kind];
  return handle?.(request);
}
