import { assetKind } from "./paths";

type AssetHandlers<DevAsset> = {
  image: (request: Request) => Promise<Response | undefined>;
  development?: (request: Request) => Promise<DevAsset>;
  file?: (request: Request) => Promise<Response | undefined>;
};

export async function handleAssetRequest<DevAsset = never>(
  request: Request,
  handlers: AssetHandlers<DevAsset>,
): Promise<Response | DevAsset | undefined> {
  const kind = assetKind(request);
  return kind ? handlers[kind]?.(request) : undefined;
}
