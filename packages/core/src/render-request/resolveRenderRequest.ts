import type { RouteInfo } from "astro";

import type { MightyContext, MightyRenderRequest } from "#/types";

export type ResolvedRenderRequest =
  | { kind: "notFound"; response: { status: 404; content: string } }
  | { kind: "prerendered"; route: RouteInfo; partial: false }
  | {
      kind: "onDemand";
      route: RouteInfo;
      props: Partial<Record<string, unknown>>;
      context: Partial<MightyContext>;
      partial: boolean;
    };

export function resolveRenderRequest(
  request: MightyRenderRequest,
  pages: ReadonlyMap<string, RouteInfo>,
): ResolvedRenderRequest {
  const { page, props = {}, context = {}, partial = false } = request;

  const route = pages.get(page);
  if (!route) {
    return { kind: "notFound", response: { status: 404, content: `Page ${page} not found` } };
  }

  if (route.routeData.prerender) {
    if (partial) {
      throw new Error(`Page ${page} is prerendered, so it cannot be rendered as a partial.`);
    }
    if (Object.keys(props).length > 0) {
      throw new Error(`Page ${page} is prerendered, so a render request cannot pass it props.`);
    }
    return { kind: "prerendered", route, partial };
  }

  return { kind: "onDemand", route, props, context, partial };
}
