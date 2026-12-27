import type { MightyRenderRequest, NotFound, PageKind } from "#src/types";

export function resolveRenderRequest<Page extends { kind: PageKind }>(
  request: MightyRenderRequest,
  pages: ReadonlyMap<string, Page>,
): Page | { kind: "notFound"; response: NotFound } {
  const { page: pageName, props = {}, partial } = request;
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
