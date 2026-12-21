import type { SSRManifest } from "astro";
import { experimental_AstroContainer as AstroContainer } from "astro/container";

import { IMAGE_ROUTE } from "./paths";

type ImageHandler = (request: Request, locals?: App.Locals) => Promise<Response | undefined>;

export function createImageHandler(manifest: SSRManifest): ImageHandler {
  const route = manifest.routes.find(
    ({ routeData }) =>
      routeData.origin === "internal" &&
      routeData.type === "endpoint" &&
      routeData.route === IMAGE_ROUTE,
  );
  if (!route) return async () => undefined;

  const path = manifest.base.replace(/\/$/, "") + IMAGE_ROUTE;
  const { component } = route.routeData;
  const load = manifest.pageMap?.get(component);

  return async (request, locals) => {
    if (new URL(request.url).pathname !== path) return undefined;
    if (!load) throw new Error(`Missing image endpoint module for ${component}`);
    const endpoint = await (await load()).page();
    const container = await AstroContainer.create({
      manifest: { ...manifest, routes: [], middleware: undefined },
    });
    // @ts-expect-error Endpoint modules export HTTP methods instead of a page factory.
    return container.renderToResponse(endpoint, { routeType: "endpoint", request, locals });
  };
}
