import path from "node:path";

import type { RouteData, SSRManifest } from "astro";
import { experimental_AstroContainer as AstroContainer } from "astro/container";
import type { AstroComponentFactory } from "astro/runtime/server/index.js";
import type { Element } from "hast";

import { handleRenderRequest } from "#/render-request/index";
import type {
  MightyRenderRequest,
  MightyServerOptions,
  MightyStartMiddleware,
  MightyStartOptions,
} from "#/types";
import { getBuildPathsFromInlineConfig } from "#/utils/getBuildPathsFromInlineConfig";

import { importManifestAndRenderers } from "./importManifestAndRenderers";

type RouteInfo = SSRManifest["routes"][number];

/**
 * Returns a render function that can be used to render Astro components in production.
 *
 * This will throw an error if the project has not been built yet.
 */
export async function start(options?: MightyStartOptions): Promise<MightyStartMiddleware> {
  const resolvedOptions: MightyServerOptions = options ?? {};

  const { buildServerPath } = getBuildPathsFromInlineConfig(resolvedOptions.config ?? {});

  const { manifest, renderers } = await importManifestAndRenderers(resolvedOptions.config ?? {});

  const container = await AstroContainer.create({
    manifest,
    renderers,
    async resolve(s) {
      return manifest.entryModules[s] ?? s;
    },
  });

  const routes = manifest.routes.map((routeInfo) => ({ ...routeInfo.routeData, routeInfo }));

  return {
    render: (request: MightyRenderRequest) =>
      handleRenderRequest(request, {
        root: manifest.rootDir,
        srcDir: manifest.srcDir,
        routes,
        onPrerenderedPage: (route) => ({
          redirectTo: getPrerenderedPageUrl(route, manifest),
        }),
        loadPage: async ({ component, routeInfo }) => {
          const entryModule =
            manifest.entryModules[
              `\u0000virtual:astro:page:${component.replace(/\.astro$/, "@_@astro")}`
            ];
          if (!entryModule) {
            throw new Error(`The build has no entry module for ${component}`);
          }
          const page: AstroComponentFactory = await import(
            path.join(buildServerPath, entryModule)
          ).then((module) => module.page().default);

          return { container, component: page, headTags: routeInfo.styles.map(toStyleTag) };
        },
      }),
  };
}

const STATUS_CODE_PAGES = new Set(["/404", "/500", "/3xx"]);

/** Mirrors Astro's `getOutFolder` and `getOutFile` for pages (astro/dist/core/build/common.js). */
function getPrerenderedPageUrl(route: RouteData, manifest: SSRManifest): string {
  const pathname = route.pathname ?? "/";
  const writesIndexFile =
    manifest.buildFormat === "directory"
      ? !STATUS_CODE_PAGES.has(pathname)
      : manifest.buildFormat === "preserve" && route.isIndex;
  const fileName =
    pathname === "/" ? "/index.html" : `${pathname}${writesIndexFile ? "/index.html" : ".html"}`;
  return `${manifest.base.replace(/\/$/, "")}${fileName}`;
}

function toStyleTag(style: RouteInfo["styles"][number]): Element {
  switch (style.type) {
    case "inline":
      return {
        type: "element",
        tagName: "style",
        properties: {
          type: "text/css",
        },
        children: [{ type: "text", value: style.content }],
      };
    case "external":
      return {
        type: "element",
        tagName: "link",
        properties: {
          rel: ["stylesheet"],
          href: style.src,
        },
        children: [],
      };
    default:
      style satisfies never;
      throw new Error(`Unknown style type in manifest: ${JSON.stringify(style)}`);
  }
}
