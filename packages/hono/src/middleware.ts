import type { MightyInstance } from "@gomighty/core";

import type { MightyMiddlewareHandler, SharedContext } from "./types";

const nonEnumerable = Symbol("non-enumerable");

function updateContext(context: Record<PropertyKey, unknown>, data: Partial<SharedContext>) {
  // Read every value before writing so a throwing getter leaves the context intact.
  const source: object = Object(data);
  const keys = Reflect.ownKeys(source);
  const values = keys.map((key): unknown =>
    Object.prototype.propertyIsEnumerable.call(source, key)
      ? Reflect.get(source, key)
      : nonEnumerable,
  );
  keys.forEach((key, index) => {
    const value = values[index];
    if (value === nonEnumerable) return;
    // Bypass inherited setters such as __proto__.
    if (key in Object.prototype) {
      Object.defineProperty(context, key, {
        value,
        writable: true,
        enumerable: true,
        configurable: true,
      });
    } else {
      context[key] = value;
    }
  });
  return context;
}

export function createMiddleware(instance: MightyInstance): MightyMiddlewareHandler {
  return async (c, next) => {
    const asset = await instance.handleAssetRequest(c.req.raw);
    if (asset) return new Response(asset.body, asset);

    let context: Record<PropertyKey, unknown> = {};
    let state: "published" | "private" | "reading" = "published";

    c.set("share", (data) => {
      if (state === "private") {
        // A getter may call share or render while this update is in progress.
        state = "reading";
        context = updateContext(context, data);
      } else {
        context = { ...context, ...data };
      }
      state = "private";
    });

    function contextForRender() {
      if (state === "reading") context = { ...context };
      state = "published";
      return context;
    }

    c.setRenderer(async (request) => {
      const response = await instance.render({ ...request, context: contextForRender() });
      return "redirectTo" in response
        ? c.redirect(response.redirectTo)
        : c.html(response.content, response.status);
    });
    return next();
  };
}
