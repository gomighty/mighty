import type { MightyInstance } from "@gomighty/core";

import type { MightyMiddlewareHandler, SharedContext } from "./types";

export function createMiddleware(instance: MightyInstance): MightyMiddlewareHandler {
  return async (c, next) => {
    const asset = await instance.handleAssetRequest(c.req.raw);
    if (asset) return new Response(asset.body, asset);

    let context: Partial<SharedContext> = {};
    c.set("share", (data) => {
      context = { ...context, ...data };
    });
    c.set("renderRaw", (request) => instance.render({ ...request, context }));
    c.setRenderer(async (request) => {
      const response = await c.var.renderRaw(request);
      return c.html(response.content, response.status);
    });
    return next();
  };
}
