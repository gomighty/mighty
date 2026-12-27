import type { SSRManifest } from "astro";
import { experimental_AstroContainer as AstroContainer } from "astro/container";
import type { AstroComponentFactory } from "astro/runtime/server/index.js";

import { runInContext } from "#/shared-context";
import type { MightyHead, MightyRenderResult } from "#/types";

import { withHead } from "./head.ts";
import type { ResolvedRenderRequest } from "./resolveRenderRequest.ts";

export { collectHead } from "./head.ts";

export async function renderPage(
  request: Exclude<ResolvedRenderRequest, { kind: "notFound" }>,
  page: AstroComponentFactory,
  manifest: SSRManifest,
  resolveAsset: (id: string) => Promise<string>,
  head: MightyHead,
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
  const component = partial ? page : withHead(page, head);
  const content =
    request.kind === "prerendered"
      ? await container.renderToString(component, { partial })
      : await runInContext(request.context, () =>
          container.renderToString(component, { props: request.props, partial }),
        );

  return partial ? { status: 200, content, head } : { status: 200, content };
}
