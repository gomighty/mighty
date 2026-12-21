import { env } from "cloudflare:workers";

import { handleAssetRequest as dispatchAssetRequest } from "#/asset-request/handler";
import { MightyConnectionError } from "#/errors";
import type { MightyRenderRequest, MightyRenderResult } from "#/types";

import { unwrap, type AssetReply, type Reply } from "./transport";

export { MightyConnectionError };

type Binding = {
  render(request: MightyRenderRequest): Promise<Reply>;
  handleAssetRequest(request: Request): Promise<AssetReply>;
};

function binding() {
  const { GOMIGHTY_RENDERER: renderer }: { GOMIGHTY_RENDERER?: Binding } = env;
  if (!renderer) throw new MightyConnectionError("Missing GOMIGHTY_RENDERER service binding");
  return renderer;
}

async function sendRenderRequest(request: MightyRenderRequest): Promise<Reply> {
  const renderer = binding();
  try {
    return await renderer.render(request);
  } catch (cause) {
    throw new MightyConnectionError("Cannot reach GOMIGHTY_RENDERER", { cause });
  }
}

export async function render(request: MightyRenderRequest): Promise<MightyRenderResult> {
  return unwrap(await sendRenderRequest(request));
}

async function sendAssetRequest(request: Request): Promise<Response | undefined> {
  let reply: AssetReply;
  try {
    reply = await binding().handleAssetRequest(request);
  } catch {
    return undefined;
  }
  const asset = unwrap(reply);
  // Workers RPC cannot serialize the WebSocket in Vite's HMR upgrade response.
  if (asset && "viteUrl" in asset) return fetch(new Request(asset.viteUrl, request));
  return asset;
}

export function handleAssetRequest(request: Request): Promise<Response | undefined> {
  return dispatchAssetRequest(request, sendAssetRequest);
}
