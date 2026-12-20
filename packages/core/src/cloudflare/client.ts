import { env } from "cloudflare:workers";

import { ASSET_MOUNT, isDevAsset } from "#/development/paths";
import { MightyConnectionError } from "#/errors";
import type { MightyRenderRequest, MightyRenderResult } from "#/types";

import type { Reply } from "./transport";

export { MightyConnectionError };

type Binding = {
  render(request: MightyRenderRequest): Promise<Reply>;
  fetch(request: Request): Promise<Response>;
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
  const reply = await sendRenderRequest(request);
  if ("error" in reply) throw Object.assign(new Error(reply.error.message), reply.error);
  return reply.result;
}

export async function handleAssetRequest(request: Request): Promise<Response | undefined> {
  if (request.method !== "GET" && request.method !== "HEAD") return undefined;
  const url = new URL(request.url);
  const { pathname } = url;
  if (!isDevAsset(pathname) && !/\.[^/]+$/.test(pathname)) return undefined;
  try {
    if (isDevAsset(pathname) && !pathname.startsWith(ASSET_MOUNT)) {
      url.pathname = ASSET_MOUNT + pathname;
      request = new Request(url, request);
    }
    const response = await binding().fetch(request);
    if (response.status === 404 || response.status === 503) return undefined;
    return response;
  } catch {
    return undefined;
  }
}
