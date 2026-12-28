import type { MightyRenderRequest, PageKind } from "#/types";

export class MightyPageNotFoundError extends Error {
  name = "MightyPageNotFoundError";

  readonly page: string;

  constructor(page: string) {
    super(`Page ${page} not found`);
    this.page = page;
  }
}

export function resolveRenderRequest<Page extends { kind: PageKind }>(
  request: MightyRenderRequest,
  pages: ReadonlyMap<string, Page>,
): Page {
  const { page: pageName, props = {}, slots, partial } = request;
  const page = pages.get(pageName);
  if (!page) throw new MightyPageNotFoundError(pageName);

  if (page.kind === "prerendered") {
    if (partial) {
      throw new Error(`Page ${pageName} is prerendered, so it cannot be rendered as a partial.`);
    }
    if (slots !== undefined) {
      throw new Error(`Page ${pageName} is prerendered, so a render request cannot pass it slots.`);
    }
    if (Object.keys(props).length > 0) {
      throw new Error(`Page ${pageName} is prerendered, so a render request cannot pass it props.`);
    }
  }
  return page;
}
