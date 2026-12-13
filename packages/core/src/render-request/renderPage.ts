import type { SSRManifest } from "astro";
import type { experimental_AstroContainer as AstroContainer } from "astro/container";
import type { AstroComponentFactory } from "astro/runtime/server/index.js";

import { runInContext } from "#/context/index";
import type {
  MightyPartialResult,
  MightyRenderRequest,
  MightyRenderResult,
  MightyServer,
} from "#/types";

import { headAssets, renderDocument, renderHead } from "./head";
import type { ResolvedRenderRequest } from "./resolveRenderRequest";

export type ServerImplementation<Mode extends MightyServer["mode"]> = Omit<
  Extract<MightyServer, { mode: Mode }>,
  "render"
> & {
  render: (
    request: MightyRenderRequest,
  ) => ReturnType<Extract<MightyServer, { mode: Mode }>["render"]>;
};

export async function renderPage(
  request: Exclude<ResolvedRenderRequest, { kind: "notFound" }>,
  page: AstroComponentFactory,
  {
    manifest,
    Container,
    resolve,
    assetUrl,
    devAssets = [],
  }: {
    manifest: SSRManifest;
    Container: typeof AstroContainer;
    resolve: (id: string) => Promise<string>;
    assetUrl: (path: string) => string;
    devAssets?: string[];
  },
): Promise<Extract<MightyRenderResult, { status: 200 }>> {
  const { partial, route } = request;
  const container = await Container.create({
    // Astro inserts a synthetic route into this array on every render.
    manifest: { ...manifest, routes: [], userAssetsBase: "" },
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
  return partial ? result : { status: 200, content: renderDocument(content, renderHead(result)) };
}
