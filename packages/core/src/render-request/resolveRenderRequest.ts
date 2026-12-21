import type { JsonRecord, MightyRenderRequest, MightyRenderResult, NotFound } from "#/types";

export type PageEntry<Static, Live> = { prerendered: Static } | { onDemand: Live };

export type PageRegistry = {
  imageEndpoint: string;
  pages: Record<string, PageEntry<string, true>>;
};

export type ResolvedRenderRequest<Static, Live> =
  | { kind: "notFound"; response: NotFound }
  | { kind: "prerendered"; route: Static; partial: false }
  | {
      kind: "onDemand";
      route: Live;
      props: JsonRecord;
      context: JsonRecord;
      partial: boolean;
    };

export function resolveRenderRequest<Static, Live>(
  request: MightyRenderRequest,
  pages: ReadonlyMap<string, PageEntry<Static, Live>>,
): ResolvedRenderRequest<Static, Live> {
  const { component: pageName, props = {}, context = {}, partial = false } = request;
  const page = pages.get(pageName);
  if (!page) {
    return { kind: "notFound", response: { status: 404, content: `Page ${pageName} not found` } };
  }

  if ("prerendered" in page) {
    if (partial) {
      throw new Error(`Page ${pageName} is prerendered, so it cannot be rendered as a partial.`);
    }
    if (Object.keys(props).length > 0) {
      throw new Error(`Page ${pageName} is prerendered, so a render request cannot pass it props.`);
    }
    return { kind: "prerendered", route: page.prerendered, partial };
  }
  return { kind: "onDemand", route: page.onDemand, props, context, partial };
}

export function createProductionRender(
  registry: PageRegistry,
  readHtml: (file: string) => Promise<string>,
  renderOnDemand: (request: MightyRenderRequest) => Promise<MightyRenderResult>,
) {
  const pages = new Map(Object.entries(registry.pages));
  return async (request: MightyRenderRequest): Promise<MightyRenderResult> => {
    const resolved = resolveRenderRequest(request, pages);
    if (resolved.kind === "notFound") return resolved.response;
    if (resolved.kind === "prerendered") {
      return { status: 200, content: await readHtml(resolved.route) };
    }
    return renderOnDemand(request);
  };
}
