import path from "node:path";

import type { SSRManifest } from "astro";

import { collectHead } from "./assets";
import { indexPages } from "./pages";
import type { Runtime } from "./renderer";

const statusPages = new Set(["/404", "/500", "/3xx"]);

export function createProductionRuntime(manifest: SSRManifest): Runtime {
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
    pages: indexPages(manifest),
    getPrerenderedPath(page) {
      if (page.pathname === undefined) throw new Error(`Missing pathname for ${page.component}`);
      const base = manifest.base.replace(/\/$/, "");
      const pathname = encodeURI(page.pathname.replace(/\/$/, ""));
      if (!pathname) return `${base}/index.html`;

      const useIndex =
        manifest.buildFormat === "preserve"
          ? page.isIndex
          : manifest.buildFormat === "directory" && !statusPages.has(pathname);
      return `${base}${pathname}${useIndex ? "/index.html" : ".html"}`;
    },
    async loadPage(component) {
      const loadPageModule = manifest.pageMap?.get(component);
      if (!loadPageModule) throw new Error(`The build has no entry module for ${component}`);
      return await loadPageModule()
        .then((module) => module.page())
        .then((page) => page.default);
    },
    async resolveAsset(id) {
      const file = manifest.entryModules[id];
      if (file === undefined) throw new Error(`Unable to resolve [${id}]`);
      return assetUrl(file);
    },
    getHeadTags: async (route) => collectHead(route, assetUrl),
  };
}
