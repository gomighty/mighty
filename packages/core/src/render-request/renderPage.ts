import type { SSRManifest } from "astro";
import { experimental_AstroContainer as AstroContainer } from "astro/container";
import type { AstroComponentFactory } from "astro/runtime/server/index.js";

import { runInContext } from "#/context/run";
import type { MightyPartialResult, MightyRenderRequest, MightyRenderResult } from "#/types";

import { renderDocument } from "./head";
import type { PageKind } from "./resolveRenderRequest";

export async function renderPage(
  request: MightyRenderRequest & { kind: PageKind },
  page: AstroComponentFactory,
  manifest: SSRManifest,
  resolveAsset: (id: string) => Promise<string>,
  headTags: string[],
): Promise<Extract<MightyRenderResult, { status: 200 }>> {
  const { partial = false, context = {}, props = {} } = request;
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
      : await runInContext(context, () => container.renderToString(page, { props, partial }));

  const result: MightyPartialResult = { status: 200, content, head: headTags };
  return partial ? result : { status: 200, content: renderDocument(result) };
}
