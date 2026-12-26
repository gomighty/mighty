import type { MightyInstance } from "@gomighty/core";

import type { MightyMiddlewareHandler, SharedContext } from "./types";

export function createMiddleware(instance: MightyInstance): MightyMiddlewareHandler {
  return async (c, next) => {
    const asset = await instance.handleAssetRequest(c.req.raw);
    if (asset) return new Response(asset.body, asset);

    let context: Partial<SharedContext> = {};
    let writable = false;
    let renders = 0;
    c.set("share", (data) => {
      if (writable) {
        // Getters can throw, start a render, or call share again.
        const previous = context;
        const rendersBefore = renders;
        writable = false;
        const updates = { ...data };
        if (rendersBefore === renders) {
          // Define own data properties even for symbols and __proto__.
          for (const key of Reflect.ownKeys(updates)) {
            const descriptor = Object.getOwnPropertyDescriptor(updates, key);
            if (descriptor) Object.defineProperty(previous, key, descriptor);
          }
          context = previous;
        } else {
          context = { ...previous, ...updates };
        }
      } else {
        context = { ...context, ...data };
      }
      writable = true;
    });
    c.setRenderer(async (request) => {
      const renderRequest = { ...request, context };
      renders++;
      writable = false;
      const response = await instance.render(renderRequest);
      return "redirectTo" in response
        ? c.redirect(response.redirectTo)
        : c.html(response.content, response.status);
    });
    return next();
  };
}
