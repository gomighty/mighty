import type { SSRManifest } from "astro";
import type { AstroComponentFactory } from "astro/runtime/server/index.js";
import type * as ServerInfo from "virtual:mighty-dev";

import { ASSET_MOUNT } from "#/asset-request/paths";
import { collectDevHead } from "#/development/head";
import { indexPages } from "#/render-request/pages";
import type { Runtime } from "#/render-request/renderer";

export function getServerInfo(): Promise<typeof ServerInfo> {
  return import("virtual:mighty-dev");
}

function assetUrl(id: string) {
  return ASSET_MOUNT + "/" + id.replace(/^\//, "");
}

export async function viteAsset(request: Request): Promise<Request> {
  const url = new URL(request.url);
  const { origin } = await getServerInfo();
  const target = new URL(origin);
  target.pathname = url.pathname;
  target.search = url.search;
  // Workers RPC cannot serialize the WebSocket in Vite's HMR upgrade response.
  return new Request(target, request);
}

export function createDevelopmentRuntime(manifest: SSRManifest): Runtime {
  return {
    manifest,
    get pages() {
      return indexPages(manifest);
    },
    async loadPage(component) {
      const page: { default: AstroComponentFactory } = await import(
        /* @vite-ignore */ new URL(component, manifest.rootDir).href
      );
      return page.default;
    },
    async resolveAsset(id) {
      const root = manifest.rootDir.pathname;
      if (id.startsWith(root)) return assetUrl(id.slice(root.length));
      return assetUrl(id.startsWith("/") ? id : "/@id/" + id);
    },
    async getHeadTags(route) {
      const { devCSSMap } = await import("virtual:astro:dev-css-all");
      return collectDevHead(route, assetUrl, devCSSMap);
    },
  };
}
