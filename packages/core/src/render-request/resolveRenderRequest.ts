import type { RouteInfo } from "astro";

import type { MightyRenderRequest } from "#/types";

export type ResolvedRenderRequest =
  | { kind: "notFound"; response: { status: 404; content: string } }
  | { kind: "prerendered"; route: RouteInfo; partial: false }
  | {
      kind: "onDemand";
      route: RouteInfo;
      props: Record<string, unknown>;
      context: Record<string, unknown>;
      partial: boolean;
    };

export function resolveRenderRequest(
  request: MightyRenderRequest,
  pages: ReadonlyMap<string, RouteInfo>,
): ResolvedRenderRequest {
  const { component: pageName, props = {}, context = {}, partial = false } = request;

  const route = pages.get(pageName);
  if (!route) {
    return { kind: "notFound", response: { status: 404, content: `Page ${pageName} not found` } };
  }

  if (route.routeData.prerender) {
    if (partial) {
      throw new Error(`Page ${pageName} is prerendered, so it cannot be rendered as a partial.`);
    }
    if (Object.keys(props).length > 0) {
      throw new Error(`Page ${pageName} is prerendered, so a render request cannot pass it props.`);
    }
    return { kind: "prerendered", route, partial };
  }

  return { kind: "onDemand", route, props, context, partial };
}
