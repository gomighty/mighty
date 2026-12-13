import { createMighty } from "@gomighty/core";

import type { MightyHonoOptions, MightyMiddlewareHandler, SharedContext } from "./types";

export function createMightyMiddleware(options: MightyHonoOptions = {}): {
  middleware: MightyMiddlewareHandler;
  stop: () => Promise<void>;
} {
  const mode =
    options.mode ?? (process.env.NODE_ENV === "development" ? "development" : "production");
  const config = { root: "./astro", ...options.config };
  const ready = createMighty(
    mode === "development" ? { mode, config, assetOrigin: options.assetOrigin } : { mode, config },
  ).then(
    (server) => ({ server }),
    (error: unknown) => ({ error }),
  );

  const middleware: MightyMiddlewareHandler = async (c, next) => {
    const result = await ready;
    if ("error" in result) throw result.error;
    const { server } = result;
    if (server.mode === "development") {
      const asset = await server.handleAssetRequest(c.req.raw);
      if (asset) return asset;
    }

    const context: Partial<SharedContext> = {};
    c.set("share", (data) => {
      Object.assign(context, data);
    });
    c.setRenderer(async (request) => {
      const response = await server.render({ ...request, context });
      return "redirectTo" in response
        ? c.redirect(response.redirectTo)
        : c.html(response.content, response.status);
    });
    return next();
  };

  return {
    middleware,
    async stop() {
      const result = await ready;
      if ("server" in result) await result.server.stop();
    },
  };
}
