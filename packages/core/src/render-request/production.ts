import path from "node:path";

import type { SSRManifest } from "astro";

import { collectHead } from "./assets";
import type { Runtime } from "./renderer";

export function createProductionRuntime(
  manifest: SSRManifest,
  prerenderedPaths: Record<string, string>,
): Runtime {
  function assetUrl(file: string) {
    if (!file || file.startsWith("data:")) return file;
    let prefix = manifest.assetsPrefix;
    if (typeof prefix === "object") {
      const ext = path.posix.extname(new URL(file, "https://astro.build").pathname).slice(1);
      prefix = prefix[ext] || prefix.fallback;
    }
    return `${(prefix || manifest.base).replace(/\/$/, "")}/${file.replace(/^\//, "")}`;
  }

  return {
    manifest,
    prerenderedPaths,
    async loadPage(component) {
      const loadPageModule = manifest.pageMap?.get(component);
      if (!loadPageModule) throw new Error(`The build has no entry module for ${component}`);
      return await loadPageModule()
        .then((module) => module.page())
        .then((page) => page.default);
    },
    assets: async (route) => ({
      async resolve(id) {
        const file = manifest.entryModules[id];
        if (file === undefined) throw new Error(`Unable to resolve [${id}]`);
        return assetUrl(file);
      },
      head: collectHead(route, assetUrl),
    }),
  };
}
