import { randomUUID } from "node:crypto";
import { rm } from "node:fs/promises";
import path from "node:path";

import { readBuildOutput } from "@cloudflare/build-output-utils";
import { build, type AstroInlineConfig } from "astro";
import { Hono } from "hono";
import type { TestHarness } from "wrangler";

import { createMiddleware } from "@/middleware";
import { createInstance, type MightyHonoOptions } from "@/node/instance";
import type { SharedContext } from "@/types";

declare module "@/types" {
  interface SharedContext {
    user?: string;
    reqId?: string;
  }
}

type AppEnv = {
  Variables: {
    share: (data: Partial<SharedContext>) => void;
  };
};

export function getFixture(
  fixtureName: string,
  options?: AstroInlineConfig,
): {
  fixtureRoot: string;
  build: (output: "static" | "server") => Promise<void>;
  createApp: (mode?: MightyHonoOptions["mode"]) => Promise<Hono<AppEnv>>;
  clean: () => Promise<void>;
} {
  const fixtureRoot = path.join(import.meta.dirname, "..", "fixtures", fixtureName);
  const instanceDir = path.join(fixtureRoot, ".tmp", randomUUID());
  const config: AstroInlineConfig = {
    ...options,
    root: fixtureRoot,
    logLevel: "warn",
    outDir: path.join(instanceDir, "dist"),
    cacheDir: path.join(instanceDir, "cache"),
    vite: { cacheDir: path.join(instanceDir, "vite"), server: { ws: false } },
  };
  let stop: (() => Promise<void>) | undefined;

  return {
    fixtureRoot,
    build: (output) => build({ ...config, output }),
    createApp: async (mode) => {
      const instance = await createInstance({ mode, config });
      stop = instance.stop;
      const app = new Hono<AppEnv>();
      app.use(createMiddleware(instance));
      return app;
    },
    clean: async () => {
      await stop?.();
      await rm(instanceDir, { recursive: true, force: true });
    },
  };
}

export function imageEndpointUrl(html: string): string {
  const src = html.match(/src="([^"]*\/_image\?[^"]+)"/)?.[1];
  if (!src) throw new Error("Missing Astro image URL");
  return src.replaceAll("&amp;", "&");
}

export async function startStaticWorker(): Promise<TestHarness> {
  const { createTestHarness } = await import("wrangler");
  const { fixtureRoot: root } = getFixture("cloudflare");
  await build({
    root: path.join(root, "astro"),
    output: "static",
    srcDir: "../../basic/src/",
    logLevel: "warn",
  });
  const server = createTestHarness({
    root,
    workers: [{ configPath: "wrangler.jsonc", env: "static" }],
  });
  await server.listen();
  return server;
}

export async function startCloudflareFixture(): Promise<{
  rendererAssets: string;
  request: TestHarness["fetch"];
  setRendererAvailable: (available: boolean) => Promise<void>;
  stop: () => Promise<void>;
}> {
  const { createTestHarness } = await import("wrangler");
  const { fixtureRoot: root } = getFixture("cloudflare");
  const astro = path.join(root, "astro");
  await build({ root: astro, logLevel: "warn" });
  const { config, bundleDir, assetsDir } = (await readBuildOutput(astro)).workers.default;
  if (!bundleDir || !assetsDir || !config.manifest) throw new Error("Missing Worker output");

  const backend = { configPath: "wrangler.jsonc" };
  const renderer = {
    config: {
      name: config.name,
      compatibility_date: config.compatibilityDate,
      main: path.join(bundleDir, config.manifest.mainModule),
      images: { binding: "IMAGES" },
      assets: {
        directory: assetsDir,
        binding: "ASSETS",
        html_handling: config.assets?.htmlHandling,
      },
    },
  };
  const server = createTestHarness({ root, workers: [backend, renderer] });
  await server.listen();
  return {
    rendererAssets: assetsDir,
    request: (url, init) => server.fetch(url, init),
    setRendererAvailable: (available) =>
      server.update({
        root,
        workers: [
          available ? backend : { ...backend, bindingOverrides: { GOMIGHTY_RENDERER: "offline" } },
          renderer,
        ],
      }),
    stop: () => server.close(),
  };
}
