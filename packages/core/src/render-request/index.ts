import type { experimental_AstroContainer as AstroContainer } from "astro/container";
import type { AstroComponentFactory } from "astro/runtime/server/index.js";
import type { Element } from "hast";

import { runInContext } from "#/context/index";
import type { MightyRenderRequest } from "#/types";
import { injectTagsIntoHead } from "#/utils/injectTagsIntoHead";

import { findPage, getPagesDir, type PageRoute } from "./pages";

export type LoadedPage = {
  container: AstroContainer;
  component: AstroComponentFactory;
  headTags: Element[];
};

export type RenderRequestMode<Route extends PageRoute, PrerenderedOutcome> = {
  root: URL;
  srcDir: URL;
  routes: readonly Route[];
  loadPage: (route: Route) => Promise<LoadedPage>;
  onPrerenderedPage: "renderWithoutContext" | ((route: Route) => PrerenderedOutcome);
};

export async function handleRenderRequest<Route extends PageRoute, PrerenderedOutcome = never>(
  request: MightyRenderRequest,
  mode: RenderRequestMode<Route, PrerenderedOutcome>,
): Promise<{ status: 200 | 404; content: string } | PrerenderedOutcome> {
  const { component: pageName, props = {}, context = {}, partial = true } = request;

  const route = findPage(mode.routes, getPagesDir(mode.root, mode.srcDir), pageName);
  if (!route) {
    return { status: 404, content: `Page ${pageName} not found` };
  }

  if (route.prerender) {
    if (Object.keys(props).length > 0) {
      throw new Error(
        `Page ${pageName} is prerendered, so a render request cannot pass it props. Opt it out of prerendering with \`export const prerender = false\`.`,
      );
    }
    if (mode.onPrerenderedPage !== "renderWithoutContext") {
      return mode.onPrerenderedPage(route);
    }
  }

  const { container, component, headTags } = await mode.loadPage(route);
  const renderPage = () => container.renderToString(component, { props, partial });
  const content = await (route.prerender ? renderPage() : runInContext(context, renderPage));

  return { status: 200, content: injectTagsIntoHead(content, headTags, partial) };
}
