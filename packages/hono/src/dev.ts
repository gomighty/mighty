import { dev, type MightyServerOptions } from "@gomighty/core";
import { mergeConfig } from "astro/config";
import { createMiddleware } from "hono/factory";

import type { MightyMiddlewareHandler } from "./types";
import { runConnectMiddleware } from "./utils/runConnectMiddleware.ts";

const MIGHTY_DEV_ROOT = "/__mighty__";

export function devMiddleware(options?: MightyServerOptions): MightyMiddlewareHandler {
  return createDevServer(options).middleware;
}

export function createDevServer(options?: MightyServerOptions): {
  middleware: MightyMiddlewareHandler;
  stop: () => Promise<void>;
} {
  const mightyConfig: MightyServerOptions = {
    ...options,
    config: mergeConfig(
      { root: "./astro", vite: { base: MIGHTY_DEV_ROOT } },
      options?.config ?? {},
    ),
  };

  const setupDevPromise = dev(mightyConfig);

  const middleware: MightyMiddlewareHandler = createMiddleware(async (c, next) => {
    const { render, viteMiddleware } = await setupDevPromise;

    if (
      c.req.method === "GET" &&
      (c.req.path.includes(MIGHTY_DEV_ROOT) || c.req.path === "/__open-in-editor")
    ) {
      return runConnectMiddleware(viteMiddleware, c);
    }

    const address = new URL(MIGHTY_DEV_ROOT, new URL(c.req.url).origin).toString();
    const sharedData: Record<string, unknown> = {};

    c.setRenderer(async (req) => {
      const response = await render({ ...req, context: sharedData, address });
      return c.html(response.content, response.status);
    });

    c.set("share", (dataToShare: Record<string, unknown>) => {
      Object.assign(sharedData, dataToShare);
    });

    return next();
  });

  return {
    middleware,
    stop: async () => {
      const { stop } = await setupDevPromise;
      await stop();
    },
  };
}
