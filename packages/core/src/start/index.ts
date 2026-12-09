import path from "node:path";

import type { SSRManifest } from "astro";
import { experimental_AstroContainer as AstroContainer } from "astro/container";
import type { AstroComponentFactory } from "astro/runtime/server/index.js";
import type { Element } from "hast";

import { runInContext } from "#/context/index";
import { indexPages, resolveRenderRequest } from "#/render-request/index";
import type {
  MightyRenderRequest,
  MightyServerOptions,
  MightyStartMiddleware,
  MightyStartOptions,
} from "#/types";
import { getBuildPathsFromInlineConfig } from "#/utils/getBuildPathsFromInlineConfig";
import { injectTagsIntoHead } from "#/utils/injectTagsIntoHead";
import { PRERENDERED_PAGES_MODULE } from "#/utils/prerenderedPages";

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

  const prerenderedPages: Record<string, string> = await import(
    path.join(buildServerPath, PRERENDERED_PAGES_MODULE)
  ).then((module) => module.default);

  const pages = indexPages(
    manifest.routes.map((routeInfo) => ({ ...routeInfo.routeData, routeInfo })),
    manifest.rootDir,
    manifest.srcDir,
  );

  return {
    render: async (request: MightyRenderRequest) => {
      const resolved = resolveRenderRequest(request, pages);
      if (resolved.kind === "notFound") {
        return resolved.response;
      }
      if (resolved.kind === "prerendered") {
        const outputFile = prerenderedPages[resolved.route.route];
        if (!outputFile) {
          throw new Error(`The build has no output file for ${resolved.route.component}`);
        }
        return { redirectTo: `${manifest.base.replace(/\/$/, "")}/${outputFile}` };
      }

      const { route, props, context, partial } = resolved;
      const entryModule =
        manifest.entryModules[
          `\u0000virtual:astro:page:${route.component.replace(/\.astro$/, "@_@astro")}`
        ];
      if (!entryModule) {
        throw new Error(`The build has no entry module for ${route.component}`);
      }
      const page: AstroComponentFactory = await import(
        path.join(buildServerPath, entryModule)
      ).then((module) => module.page().default);

      const content = await runInContext(context, () =>
        container.renderToString(page, { props, partial }),
      );
      return {
        status: 200,
        content: injectTagsIntoHead(content, route.routeInfo.styles.map(toStyleTag), partial),
      };
    },
  };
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
