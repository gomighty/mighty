import { type MightyStartOptions, type SharedContext, start } from "@gomighty/core";
import { mergeConfig } from "astro/config";
import { createMiddleware } from "hono/factory";

import type { MightyMiddlewareHandler } from "./types";

export function startMiddleware(options?: MightyStartOptions): MightyMiddlewareHandler {
  const mightyConfig: MightyStartOptions = {
    config: mergeConfig({ root: "./astro" }, options?.config ?? {}),
  };

  const setupStartPromise = start(mightyConfig);

  return createMiddleware(async (c, next) => {
    const { render } = await setupStartPromise;
    const sharedData: Partial<SharedContext> = {};

    c.setRenderer(async (req) => {
      const response = await render({ ...req, context: sharedData });
      if ("redirectTo" in response) {
        return c.redirect(response.redirectTo);
      }
      return c.html(response.content, response.status);
    });

    c.set("share", (dataToShare: Partial<SharedContext>) => {
      Object.assign(sharedData, dataToShare);
    });

    await next();
  });
}
