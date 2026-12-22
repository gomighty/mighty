import type { JsonRecord, MightyRenderRequest, MightyRenderResult } from "@gomighty/core";

import type { MightyMiddlewareHandler } from "./types";

type Renderer = {
  render: (request: MightyRenderRequest) => Promise<MightyRenderResult>;
  handleAssetRequest: (request: Request) => Promise<Response | undefined>;
};

export function createMiddleware(renderer: Renderer): MightyMiddlewareHandler {
  return async (c, next) => {
    const asset = await renderer.handleAssetRequest(c.req.raw);
    if (asset) return new Response(asset.body, asset);

    let context: JsonRecord = {};
    c.set("share", (data) => {
      context = { ...context, ...data };
    });
    c.setRenderer(async (request) => {
      const response = await renderer.render({ ...request, context });
      if (response.status === 404) return c.text(response.content, 404);
      return c.html(response.content, response.status);
    });
    return next();
  };
}
