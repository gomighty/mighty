import type { AstroIntegration } from "astro";
import type { Plugin } from "vite";

import { configureAssets } from "#/integration";

const entrypoint = "virtual:mighty-node";

const nodeEntry: Plugin = {
  name: "mighty:node-entry",
  resolveId(id) {
    return id === entrypoint ? "\0" + id : undefined;
  },
  load(id) {
    if (id !== "\0" + entrypoint) return undefined;
    // Astro's image service reads BASE_URL in the Vite environment, which can differ from manifest.base.
    return `export { manifest } from "virtual:astro:manifest";
            export const base = import.meta.env.BASE_URL;`;
  },
};

export default function node(): AstroIntegration {
  return {
    name: "mighty-node",
    hooks: {
      "astro:config:setup": (options) => {
        options.updateConfig({ vite: { plugins: [nodeEntry] } });
        configureAssets(
          options,
          options.command === "dev" ? "astro/assets/endpoint/dev" : "astro/assets/endpoint/node",
        );
      },
      "astro:config:done": ({ setAdapter }) => {
        setAdapter({
          name: "mighty-node",
          entrypointResolution: "auto",
          serverEntrypoint: entrypoint,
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
