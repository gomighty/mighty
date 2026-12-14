import { randomUUID } from "node:crypto";
import { rm } from "node:fs/promises";
import path from "node:path";

import type { AstroInlineConfig } from "astro";
import { mergeConfig } from "astro/config";

import {
  build,
  createMighty,
  type MightyBuildOptions,
  type MightyInstance,
  type MightyOptions,
} from "#/index";

type DevInstance = Extract<MightyInstance, { mode: "development" }>;
type ProdInstance = Extract<MightyInstance, { mode: "production" }>;
export type DevRenderFunction = DevInstance["render"];

type DevOptions = Omit<Extract<MightyOptions, { mode: "development" }>, "mode">;

export function getFixture(fixtureName: string): {
  fixtureRoot: string;
  outDir: string;
  startDevServer: (params?: DevOptions) => Promise<DevInstance>;
  build: (params?: MightyBuildOptions) => Promise<void>;
  startProdServer: (params?: MightyBuildOptions) => Promise<ProdInstance>;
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
    build: (params?: MightyBuildOptions) => build({ config: config(params?.config) }),
    startProdServer: async (params?: MightyBuildOptions) => {
      instance = await createMighty({ mode: "production", config: config(params?.config) });

      return { ...instance, stop: clean };
    },
    clean,
  };
}
