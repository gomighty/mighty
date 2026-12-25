import path from "node:path";
import { fileURLToPath } from "node:url";

import type { AstroIntegration } from "astro";

import { unusedPublicDir } from "#/asset-request/integration";
import { IMAGE_ROUTE } from "#/asset-request/paths";
import { buildMetadata } from "#/integration/build-metadata";

export default function node(): AstroIntegration {
  return {
    name: "mighty-node",
    hooks: {
      "astro:config:setup": ({ command, config, updateConfig }) => {
        updateConfig({
          integrations: [
            buildMetadata(({ outDir }, clientDir) =>
              path.relative(fileURLToPath(outDir.href), clientDir),
            ),
          ],
          publicDir: unusedPublicDir(config.root),
          image: {
            endpoint: {
              route: IMAGE_ROUTE,
              entrypoint:
                config.image.endpoint.entrypoint ??
                (command === "build" ? "astro/assets/endpoint/node" : undefined),
            },
          },
        });
      },
      "astro:config:done": ({ setAdapter }) => {
        setAdapter({
          name: "mighty-node",
          entrypointResolution: "auto",
          serverEntrypoint: "virtual:astro:manifest",
          supportedAstroFeatures: {
            serverOutput: "stable",
            sharpImageService: "stable",
            hybridOutput: "stable",
          },
        });
      },
    },
  };
}
