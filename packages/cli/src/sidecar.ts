import type { MightyRenderRequest, MightyRenderResult } from "@gomighty/core";
import { proxy } from "hono/proxy";

export const renderPath = "/__mighty__/render";

type Renderer = {
  render(request: MightyRenderRequest): Promise<MightyRenderResult>;
  handleAssetRequest(request: Request): Promise<Response | undefined>;
};

export type SidecarEnv = { MIGHTY_TOKEN?: string; MIGHTY_BACKEND?: string };

// Both Node and Workers use the same private, server-to-server protocol.
// Only dev and preview proxy normal browser requests to a local Laravel process.
export function sidecar(renderer: Renderer) {
  return async (request: Request, env: SidecarEnv): Promise<Response> => {
    const { pathname, search, origin, host, protocol } = new URL(request.url);
    if (pathname === renderPath) {
      if (
        !env.MIGHTY_TOKEN ||
        request.headers.get("authorization") !== `Bearer ${env.MIGHTY_TOKEN}`
      ) {
        return new Response(null, { status: 403 });
      }
      if (request.method !== "POST")
        return new Response(null, { status: 405, headers: { Allow: "POST" } });
      const input: MightyRenderRequest = await request.json();
      return Response.json(await renderer.render(input), {
        headers: { "Cache-Control": "no-store" },
      });
    }

    const asset = await renderer.handleAssetRequest(request);
    if (asset) return asset;
    if (!env.MIGHTY_BACKEND) return new Response(null, { status: 404 });
    const headers = new Headers(request.headers);
    for (const key of request.headers.keys()) {
      if (key === "forwarded" || key.startsWith("x-forwarded-")) headers.delete(key);
    }
    headers.set("X-Forwarded-Host", host);
    headers.set("X-Forwarded-Proto", protocol.slice(0, -1));
    const response = await proxy(env.MIGHTY_BACKEND + pathname + search, {
      raw: request,
      headers,
      redirect: "manual",
    });
    // Frameworks that do not trust proxy headers generate redirects to their private port.
    const location = response.headers.get("location");
    if (location?.startsWith(env.MIGHTY_BACKEND + "/")) {
      response.headers.set("location", origin + location.slice(env.MIGHTY_BACKEND.length));
    }
    return response;
  };
}
