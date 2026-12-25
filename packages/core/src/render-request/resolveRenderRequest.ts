import type {
  MightyRenderRequest,
  MightyRenderResult,
  NotFound,
  PageKind,
  PageRegistry,
} from "#/types";

export function resolveRenderRequest<Page extends { kind: PageKind }>(
  request: MightyRenderRequest,
  pages: ReadonlyMap<string, Page>,
): Page | { kind: "notFound"; response: NotFound } {
  const { component: pageName, props = {}, partial } = request;
  const page = pages.get(pageName);
  if (!page) {
    return { kind: "notFound", response: { status: 404, content: `Page ${pageName} not found` } };
  }

  if (page.kind === "prerendered") {
    if (partial) {
      throw new Error(`Page ${pageName} is prerendered, so it cannot be rendered as a partial.`);
    }
    if (Object.keys(props).length > 0) {
      throw new Error(`Page ${pageName} is prerendered, so a render request cannot pass it props.`);
    }
  }
  return page;
}

export function createProductionRender(
  registry: PageRegistry,
  readHtml: (file: string) => Promise<string>,
  renderOnDemand: (request: MightyRenderRequest) => Promise<MightyRenderResult>,
) {
  const pages = new Map(Object.entries(registry));
  return async (request: MightyRenderRequest): Promise<MightyRenderResult> => {
    const page = resolveRenderRequest(request, pages);
    if (page.kind === "notFound") return page.response;
    if (page.kind === "prerendered") {
      return { status: 200, content: await readHtml(page.file) };
    }
    return renderOnDemand(request);
  };
}
