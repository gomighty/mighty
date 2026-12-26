import type { SSRManifest } from "astro";
import { experimental_AstroContainer as AstroContainer } from "astro/container";
import type { AstroComponentFactory } from "astro/runtime/server/index.js";

import { runInContext } from "#/shared-context";
import type { MightyPartialResult, MightyRenderResult } from "#/types";

import { renderDocument, type PageHead } from "./head.ts";
import type { ResolvedRenderRequest } from "./resolveRenderRequest.ts";

export async function renderPage(
  request: Exclude<ResolvedRenderRequest, { kind: "notFound" }>,
  page: AstroComponentFactory,
  manifest: SSRManifest,
  resolveAsset: (id: string) => Promise<string>,
  head: PageHead,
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

  const result: MightyPartialResult = { status: 200, content, head: head.tags };
  if (partial) return { ...result, head: head.tags.slice() };
  return { status: 200, content: renderDocument(result, head) };
}
