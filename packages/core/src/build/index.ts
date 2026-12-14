import { writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { type AstroInlineConfig, build as astroBuild } from "astro";
import { mergeConfig } from "astro/config";

import { PRERENDERED_PAGES_FILE } from "#/utils/moduleIds";

export type MightyBuildOptions = {
  /**
   * The Astro inline configuration to use.
   *
   * Astro configuration files (e.g. `astro.config.ts`) under the project root (specified by the `root` option) will be merged with this configuration and the Mighty default configuration.
   *
   * @see https://docs.astro.build/en/reference/programmatic-reference/#astroinlineconfig
   */
  config?: AstroInlineConfig;
};

/**
 * Builds the Astro project.
 */
export async function build(options?: MightyBuildOptions): Promise<void> {
  let serverDir: URL | undefined;

  const mightyConfig: AstroInlineConfig = {
    adapter: {
      name: "mighty-adapter",
      hooks: {
        "astro:config:done": ({ config, setAdapter }) => {
          serverDir = config.build.server;
          setAdapter({
            name: "mighty-adapter",
            entrypointResolution: "auto",
            serverEntrypoint: fileURLToPath(
              new URL("./server-entrypoint.mjs", import.meta.resolve("@gomighty/core/build")),
            ),
            supportedAstroFeatures: {
              serverOutput: "stable",
              sharpImageService: "stable",
              hybridOutput: "stable",
            },
          });
        },
        "astro:build:done": async ({ dir, assets }) => {
          if (!serverDir) {
            throw new Error("Astro did not run the Mighty adapter hooks");
          }
          const clientPath = fileURLToPath(dir);
          const outputFiles = [...assets]
            .filter((entry): entry is [string, [URL, ...URL[]]] => entry[1].length > 0)
            .reduce<Record<string, string>>((files, [route, [file]]) => {
              files[route] = path
                .relative(clientPath, fileURLToPath(file))
                .split(path.sep)
                .join("/");
              return files;
            }, {});
          await writeFile(
            new URL(PRERENDERED_PAGES_FILE, serverDir),
            `export default ${JSON.stringify(outputFiles)};\n`,
          );
        },
      },
    },
  };
  const userConfig = options?.config ?? {};

  await astroBuild(mergeConfig(userConfig, mightyConfig));
}
