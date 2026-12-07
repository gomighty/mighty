import { randomUUID } from "node:crypto";
import { rm } from "node:fs/promises";
import path from "node:path";

import type { MightyServerOptions, SharedContext } from "@gomighty/core";
import { build } from "@gomighty/core/build";
import type { AstroInlineConfig } from "astro";
import { mergeConfig } from "astro/config";
import { Hono } from "hono";
import { defaultServerConditions, type ViteDevServer } from "vite";

import { devMiddleware } from "@/dev";
import { startMiddleware } from "@/start";
import type { MightyMiddlewareHandler } from "@/types";

declare module "@gomighty/core" {
  interface SharedContext {
    user?: string;
    reqId?: string;
    theme?: string;
  }
}

type AppEnv = {
  Variables: {
    share: (data: Partial<SharedContext>) => void;
  };
};

export function getFixture(fixtureName: string): {
  fixtureRoot: string;
  outDir: string;
  build: (params?: MightyServerOptions) => Promise<void>;
  createStartApp: (params?: MightyServerOptions) => {
    app: Hono<AppEnv>;
    middleware: MightyMiddlewareHandler;
  };
  createDevApp: (params?: MightyServerOptions) => {
    app: Hono<AppEnv>;
    middleware: MightyMiddlewareHandler;
    stop: () => Promise<void>;
  };
  clean: () => Promise<void>;
} {
  const fixtureRoot = path.join(import.meta.dirname, "..", "fixtures", fixtureName);
  const instanceDir = path.join(fixtureRoot, ".tmp", randomUUID());
  const outDir = path.join(instanceDir, "dist");
  const instanceConfig: AstroInlineConfig = {
    outDir,
    cacheDir: path.join(instanceDir, "cache"),
    vite: {
      cacheDir: path.join(instanceDir, "vite"),
      ssr: { resolve: { conditions: ["source", ...defaultServerConditions] } },
    },
  };

  const clean = () => rm(instanceDir, { recursive: true, force: true });

  return {
    fixtureRoot,
    outDir,
    build: async (params) => {
      await build({
        config: mergeConfig<AstroInlineConfig>(
          {
            root: fixtureRoot,
            logLevel: "warn",
          },
          mergeConfig<AstroInlineConfig>(instanceConfig, params?.config ?? {}),
        ),
      });
    },
    createStartApp: (params) => {
      const middleware = startMiddleware({
        config: mergeConfig<AstroInlineConfig>(
          { root: fixtureRoot, logLevel: "warn" },
          mergeConfig<AstroInlineConfig>(instanceConfig, params?.config ?? {}),
        ),
      });
      const app = new Hono<AppEnv>();
      app.use(middleware);
      return { app, middleware };
    },
    createDevApp: (params) => {
      let viteServer: ViteDevServer | undefined;
      const middleware = devMiddleware({
        ...params,
        config: mergeConfig<AstroInlineConfig>(
          {
            root: fixtureRoot,
            logLevel: "warn",
            vite: {
              server: {
                ws: false,
              },
            },
            integrations: [
              {
                name: "capture-vite-server",
                hooks: {
                  "astro:server:setup": ({ server }) => {
                    viteServer ??= server;
                  },
                },
              },
            ],
          },
          mergeConfig<AstroInlineConfig>(instanceConfig, params?.config ?? {}),
        ),
      });
      const app = new Hono<AppEnv>();
      app.use(middleware);
      return {
        app,
        middleware,
        stop: async () => {
          await viteServer?.close();
          await clean();
        },
      };
    },
    clean,
  };
}
