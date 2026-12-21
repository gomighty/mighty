import { env } from "cloudflare:workers";

import { MightyConnectionError } from "#/errors";
import type { MightyRenderRequest, MightyRenderResult } from "#/types";

import type { AssetResult, RenderResult } from "./transport";

export { MightyConnectionError };

type Binding = {
  render(request: MightyRenderRequest): Promise<RenderResult>;
  handleAssetRequest(request: Request): Promise<AssetResult>;
};

function binding() {
  const { GOMIGHTY_RENDERER: renderer }: { GOMIGHTY_RENDERER?: Binding } = env;
  if (!renderer) throw new MightyConnectionError("Missing GOMIGHTY_RENDERER service binding");
  return renderer;
}

export async function render(request: MightyRenderRequest): Promise<MightyRenderResult> {
  const renderer = binding();
  let result: RenderResult;
  try {
    result = await renderer.render(request);
  } catch (cause) {
    throw new MightyConnectionError("Cannot reach GOMIGHTY_RENDERER", { cause });
  }
  if (result instanceof Error) throw result;
  return result;
}

export async function handleAssetRequest(request: Request): Promise<Response | undefined> {
  // Workers RPC transfers the body stream, which the backend still needs after a miss.
  const assetRequest = request.body
    ? new Request(request.url, { method: request.method })
    : request;
  let asset: AssetResult;
  try {
    asset = await binding().handleAssetRequest(assetRequest);
  } catch {
    return undefined;
  }
  if (asset instanceof Error) throw asset;
  // Workers RPC cannot serialize the WebSocket in Vite's HMR upgrade response.
  if (asset && "viteUrl" in asset) return fetch(new Request(asset.viteUrl, request));
  return asset;
}
