import { isProxy } from "node:util/types";

import type { MightyInstance } from "@gomighty/core";

import type { MightyMiddlewareHandler } from "./types";

function tryShareOne(context: Record<string, unknown>, data: object) {
  // Let spread handle proxies without triggering their traps twice.
  if (isProxy(data)) return false;
  const keys = Object.keys(data);
  if (keys.length !== 1 || Object.getOwnPropertySymbols(data).length) return false;

  // Leave inherited setters (including __proto__) and getters to spread.
  const key = keys[0];
  if (key === undefined || key in Object.prototype) return false;
  const property = Object.getOwnPropertyDescriptor(data, key);
  if (!property || !Object.hasOwn(property, "value")) return false;
  context[key] = property.value;
  return true;
}

export function createMiddleware(instance: MightyInstance): MightyMiddlewareHandler {
  return async (c, next) => {
    const asset = await instance.handleAssetRequest(c.req.raw);
    if (asset) return new Response(asset.body, asset);

    let context: Record<string, unknown> = {};
    let writable = false;
    c.set("share", (data) => {
      if (writable && tryShareOne(context, Object(data))) return;
      context = { ...context, ...data };
      writable = true;
    });
    c.setRenderer(async (request) => {
      const renderRequest = { ...request, context };
      writable = false;
      const response = await instance.render(renderRequest);
      return "redirectTo" in response
        ? c.redirect(response.redirectTo)
        : c.html(response.content, response.status);
    });
    return next();
  };
}
