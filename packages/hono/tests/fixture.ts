import { randomUUID } from "node:crypto";
import { cpSync } from "node:fs";
import { rm } from "node:fs/promises";
import path from "node:path";

import { build } from "@gomighty/core/build";
import type { MightyServerOptions } from "@gomighty/core/types";
import type { AstroInlineConfig } from "astro";
import { mergeConfig } from "astro/config";
import { Hono } from "hono";
import type { ViteDevServer } from "vite";

import { devMiddleware } from "@/dev";
import { startMiddleware } from "@/start";
import type { MightyMiddlewareHandler } from "@/types";

type AppEnv = {
  Variables: {
    share: (data: Record<string, unknown>) => void;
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
  // Astro writes `.astro/`, `node_modules/` and build output into the project
  // root, and its file watcher reacts to changes there. Each fixture instance
  // runs in its own copy so that tests running in parallel never share a root.
  const fixturesDir = path.join(import.meta.dirname, "..", "fixtures");
  const fixtureRoot = path.join(fixturesDir, ".tmp", `${fixtureName}-${randomUUID()}`);
  cpSync(path.join(fixturesDir, fixtureName), fixtureRoot, { recursive: true });
  const outDir = path.join(fixtureRoot, "dist");

  const clean = () => rm(fixtureRoot, { recursive: true, force: true });

  return {
    fixtureRoot,
    outDir,
    build: async (params) => {
      await build({
        config: mergeConfig<AstroInlineConfig>(
          {
            root: fixtureRoot,
            outDir,
            logLevel: "warn",
            vite: {
              build: {
                rolldownOptions: {
                  external: ["@gomighty/core/context"],
                },
              },
            },
          },
          params?.config ?? {},
        ),
      });
    },
    createStartApp: (params) => {
      const middleware = startMiddleware({
        config: mergeConfig<AstroInlineConfig>(
          { root: fixtureRoot, outDir, logLevel: "warn" },
          params?.config ?? {},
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
          params?.config ?? {},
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
