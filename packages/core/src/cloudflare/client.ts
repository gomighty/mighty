import { env } from "cloudflare:workers";

import { MightyConnectionError } from "#/errors";
import type { MightyRenderRequest, MightyRenderResult } from "#/types";

import type { AssetResult, RenderResult } from "./transport";

export { MightyConnectionError };

type Binding = {
  render(request: MightyRenderRequest): Promise<RenderResult>;
  resolveAssetRequest(request: Request): Promise<AssetResult>;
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
  if (request.method !== "GET" && request.method !== "HEAD") return undefined;

  let asset: AssetResult;
  try {
    asset = await binding().resolveAssetRequest(request);
  } catch {
    return undefined;
  }
  if (asset instanceof Error) throw asset;
  if (asset instanceof Request) return fetch(asset);
  return asset;
}
