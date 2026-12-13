import type { SSRManifest } from "astro";
import { experimental_AstroContainer as AstroContainer } from "astro/container";
import type { AstroComponentFactory } from "astro/runtime/server/index.js";

import { runInContext } from "#/context/index";
import type { MightyPartialResult, MightyRenderResult } from "#/types";

import { headAssets, renderDocument } from "./head";
import type { ResolvedRenderRequest } from "./resolveRenderRequest";

export async function renderPage(
  request: Exclude<ResolvedRenderRequest, { kind: "notFound" }>,
  page: AstroComponentFactory,
  {
    manifest,
    resolve,
    assetUrl,
    devAssets = [],
  }: {
    manifest: SSRManifest;
    resolve: (id: string) => Promise<string>;
    assetUrl: (path: string) => string;
    devAssets?: string[];
  },
): Promise<Extract<MightyRenderResult, { status: 200 }>> {
  const { partial, route } = request;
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

  const result: MightyPartialResult = {
    status: 200,
    content,
    head: [...devAssets, ...headAssets(route, assetUrl)],
  };
  return partial ? result : { status: 200, content: renderDocument(result) };
}
