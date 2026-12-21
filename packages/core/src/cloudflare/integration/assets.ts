import { existsSync } from "node:fs";
import { cp } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

import type { AstroConfig, AstroIntegration } from "astro";

export function backendAssets(): AstroIntegration {
  let config: AstroConfig;
  return {
    name: "mighty-cloudflare-assets",
    hooks: {
      "astro:config:done": ({ config: resolved }) => {
        config = resolved;
      },
      "astro:build:done": async ({ dir }) => {
        const prefix = path.posix.join(config.base, config.build.assets);
        if (prefix.split("/").includes("__mighty__")) {
          throw new Error("Public assets overlap Mighty pages");
        }
        const source = path.join(fileURLToPath(dir.href), config.build.assets);
        if (!existsSync(source)) return;

        const target = path.join(fileURLToPath(config.outDir.href), "mighty/assets", prefix);
        await cp(source, target, { recursive: true });
      },
    },
  };
}
