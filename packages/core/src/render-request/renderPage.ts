import type { SSRManifest } from "astro";
import { experimental_AstroContainer as AstroContainer } from "astro/container";
import type { AstroComponentFactory } from "astro/runtime/server/index.js";

import { runInContext } from "#/context/index";
import type { MightyPartialResult, MightyRenderResult } from "#/types";

import { type DevAssets, pageAssets } from "./assets";
import { renderDocument } from "./head";
import type { ResolvedRenderRequest } from "./resolveRenderRequest";

export async function renderPage(
  request: Exclude<ResolvedRenderRequest, { kind: "notFound" }>,
  page: AstroComponentFactory,
  manifest: SSRManifest,
  dev?: DevAssets,
): Promise<Extract<MightyRenderResult, { status: 200 }>> {
  const { partial, route } = request;
  const { resolve, head } = await pageAssets(manifest, route, dev);
  const container = await AstroContainer.create({
    manifest: {
      ...manifest,
      // Astro appends a synthetic route on every render.
      routes: [],
      // Astro prepends userAssetsBase to script URLs that resolve() has already prefixed.
      userAssetsBase: "",
    },
    renderers: manifest.renderers,
    resolve,
  });
  const content =
    request.kind === "prerendered"
      ? await container.renderToString(page, { partial })
      : await runInContext(request.context, () =>
          container.renderToString(page, { props: request.props, partial }),
        );

  const result: MightyPartialResult = { status: 200, content, head };
  return partial ? result : { status: 200, content: renderDocument(result) };
}
