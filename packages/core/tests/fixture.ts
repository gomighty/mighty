import { randomUUID } from "node:crypto";
import { rm } from "node:fs/promises";
import path from "node:path";

import { build, type AstroInlineConfig } from "astro";
import { mergeConfig } from "astro/config";

import { createMighty, type MightyInstance, type MightyOptions } from "#/index";

type DevInstance = Extract<MightyInstance, { mode: "development" }>;
type ProdInstance = Extract<MightyInstance, { mode: "production" }>;
export type DevRenderFunction = DevInstance["render"];

type ConfigOptions = Pick<MightyOptions, "config">;
type DevOptions = Omit<Extract<MightyOptions, { mode: "development" }>, "mode">;

export function getFixture(fixtureName: string): {
  fixtureRoot: string;
  outDir: string;
  startDevServer: (params?: DevOptions) => Promise<DevInstance>;
  build: (params?: ConfigOptions) => Promise<void>;
  startProdServer: (params?: ConfigOptions) => Promise<ProdInstance>;
  clean: () => Promise<void>;
} {
  const fixtureRoot = path.join(import.meta.dirname, "..", "fixtures", fixtureName);
  const instanceDir = path.join(fixtureRoot, ".tmp", randomUUID());
  const outDir = path.join(instanceDir, "dist");
  const config = (overrides: AstroInlineConfig = {}) =>
    mergeConfig<AstroInlineConfig>(
      {
        root: fixtureRoot,
        logLevel: "warn",
        outDir,
        cacheDir: path.join(instanceDir, "cache"),
        vite: { cacheDir: path.join(instanceDir, "vite") },
      },
      overrides,
    );

  let instance: MightyInstance | undefined;

  const clean = async () => {
    await instance?.stop();
    instance = undefined;
    await rm(instanceDir, { recursive: true, force: true, maxRetries: 3 });
  };

  return {
    fixtureRoot,
    outDir,
    startDevServer: async (params = {}) => {
      instance = await createMighty({
        mode: "development",
        ...params,
        config: config(
          mergeConfig<AstroInlineConfig>({ vite: { server: { ws: false } } }, params.config ?? {}),
        ),
      });
      return { ...instance, stop: clean };
    },
    build: (params?: ConfigOptions) => build(config(params?.config)),
    startProdServer: async (params?: ConfigOptions) => {
      instance = await createMighty({ mode: "production", config: config(params?.config) });

      return { ...instance, stop: clean };
    },
    clean,
  };
}
