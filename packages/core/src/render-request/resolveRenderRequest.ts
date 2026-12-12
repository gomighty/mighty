import type { MightyRenderRequest } from "#/types";

import type { PageRoute } from "./pages";

type ResolvedRenderRequest<Route extends PageRoute> =
  | { kind: "notFound"; response: { status: 404; content: string } }
  | { kind: "prerendered"; route: Route; partial: boolean }
  | {
      kind: "onDemand";
      route: Route;
      props: Record<string, unknown>;
      context: Record<string, unknown>;
      partial: boolean;
    };

export function resolveRenderRequest<Route extends PageRoute>(
  request: MightyRenderRequest,
  pages: ReadonlyMap<string, Route>,
): ResolvedRenderRequest<Route> {
  const { component: pageName, props = {}, context = {}, partial = true } = request;

  const route = pages.get(pageName);
  if (!route) {
    return { kind: "notFound", response: { status: 404, content: `Page ${pageName} not found` } };
  }

  if (route.prerender) {
    if (Object.keys(props).length > 0) {
      throw new Error(
        `Page ${pageName} is prerendered, so a render request cannot pass it props. Opt it out of prerendering with \`export const prerender = false\`.`,
      );
    }
    return { kind: "prerendered", route, partial };
  }

  return { kind: "onDemand", route, props, context, partial };
}
