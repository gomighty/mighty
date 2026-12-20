import type { AstroIntegration } from "astro";

import { configureAssets } from "#/integration";

export default function node(): AstroIntegration {
  return {
    name: "mighty-node",
    hooks: {
      "astro:config:setup": (options) => {
        configureAssets(
          options,
          options.command === "dev" ? "astro/assets/endpoint/dev" : "astro/assets/endpoint/node",
        );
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
