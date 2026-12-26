import type { SSRManifest } from "astro";
import { experimental_AstroContainer as AstroContainer } from "astro/container";
import type { AstroComponentFactory } from "astro/runtime/server/index.js";
import type { RunnableDevEnvironment } from "vite";

import { runInContext } from "#/shared-context";
import type { MightyPartialResult, MightyRenderResult } from "#/types";

import { prepareDevHead, renderDocument } from "./head.ts";
import type { ResolvedRenderRequest } from "./resolveRenderRequest.ts";

export async function renderPage(
  request: Exclude<ResolvedRenderRequest, { kind: "notFound" }>,
  page: AstroComponentFactory,
  manifest: SSRManifest,
  resolveAsset: (id: string) => Promise<string>,
  headTags: readonly string[],
  devEnv?: RunnableDevEnvironment,
): Promise<Extract<MightyRenderResult, { status: 200 }>> {
  const { partial } = request;
  const container = await AstroContainer.create({
    manifest: {
      ...manifest,
      // Astro appends a synthetic route on every render.
      routes: [],
      // Astro prepends userAssetsBase to script URLs that resolve() has already prefixed.
      userAssetsBase: "",
    },
    renderers: manifest.renderers,
    resolve: resolveAsset,
  });
  const content =
    request.kind === "prerendered"
      ? await container.renderToString(page, { partial })
      : await runInContext(request.context, () =>
          container.renderToString(page, { props: request.props, partial }),
        );

  const head = devEnv && !partial ? prepareDevHead(devEnv, headTags) : headTags;
  const result: MightyPartialResult = { status: 200, content, head };
  return partial ? result : { status: 200, content: renderDocument(result) };
}
