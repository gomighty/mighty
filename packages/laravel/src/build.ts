import { existsSync } from "node:fs";
import { cp } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { build, type AstroConfig } from "astro";

export async function buildApp(root: string, outDir: string, publicDir: string): Promise<void> {
  let resolved: AstroConfig;
  await build({
    root,
    outDir,
    integrations: [
      {
        name: "mighty:publish",
        hooks: {
          "astro:config:done": ({ config }) => {
            resolved = config;
          },
          "astro:build:done": async () => {
            const { client, assets } = resolved.build;
            const source = path.resolve(fileURLToPath(client), assets);
            const destination = path.join(publicDir, resolved.base, assets);
            if (
              !source.startsWith(fileURLToPath(client)) ||
              !destination.startsWith(publicDir + path.sep) ||
              !assets ||
              assets === "."
            ) {
              throw new Error("Set build.assets to a directory inside the Astro client output.");
            }
            if (!existsSync(source)) return;
            await cp(source, destination, {
              recursive: true,
              filter: (file) => !/\.html?$/i.test(file),
            });
          },
        },
      },
    ],
  });
}
