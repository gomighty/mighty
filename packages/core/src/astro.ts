import type { AstroIntegration } from "astro";

import { IMAGE_ROUTE } from "#/asset-request/paths";

export default function mighty(): AstroIntegration {
  return {
    name: "mighty",
    hooks: {
      "astro:config:setup": ({ command, config, updateConfig }) => {
        updateConfig({
          publicDir: new URL(".astro/.unused-public-dir-for-mighty/", config.root),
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
          name: "mighty",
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
