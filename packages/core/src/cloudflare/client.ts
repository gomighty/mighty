import { env } from "cloudflare:workers";
import metadata from "mighty-build";

import { MightyConnectionError } from "#/errors";
import { createProductionRender } from "#/render-request/resolveRenderRequest";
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

async function readHtml(file: string): Promise<string> {
  const { ASSETS }: { ASSETS?: Fetcher } = env;
  if (!ASSETS) throw new Error("Missing ASSETS binding");
  const url = new URL("https://assets.invalid");
  url.pathname = file.split("/").map(encodeURIComponent).join("/");
  const response = await ASSETS.fetch(url.href, { redirect: "manual" });
  if (response.status !== 200 || !response.headers.get("content-type")?.startsWith("text/html")) {
    throw new Error(`Failed to read prerendered page ${file} (${response.status})`);
  }
  return response.text();
}

export const render: typeof renderRemote = metadata
  ? createProductionRender(metadata.pages, readHtml, renderRemote)
  : renderRemote;

async function renderRemote(request: MightyRenderRequest): Promise<MightyRenderResult> {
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

  if (metadata && new URL(request.url).pathname !== metadata.imageEndpoint) return undefined;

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
