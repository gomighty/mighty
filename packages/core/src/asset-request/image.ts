import type { SSRManifest } from "astro";
import { experimental_AstroContainer as AstroContainer } from "astro/container";

import { getImageEndpoint, IMAGE_ROUTE } from "./paths";

type ImageHandler = (request: Request, locals?: App.Locals) => Promise<Response | undefined>;

export async function createImageHandler(manifest: SSRManifest): Promise<ImageHandler> {
  const route = manifest.routes.find(
    ({ routeData }) =>
      routeData.origin === "internal" &&
      routeData.type === "endpoint" &&
      routeData.route === IMAGE_ROUTE,
  );
  if (!route) return async () => undefined;

  const path = getImageEndpoint(manifest.base);
  const { component } = route.routeData;
  const load = manifest.pageMap?.get(component);
  if (!load) throw new Error(`Missing image endpoint module for ${component}`);
  const endpoint = await (await load()).page();

  return async (request, locals) => {
    if (new URL(request.url).pathname !== path) return undefined;
    const container = await AstroContainer.create({
      manifest: { ...manifest, routes: [], middleware: undefined },
    });
    // @ts-expect-error Endpoint modules export HTTP methods instead of a page factory.
    return container.renderToResponse(endpoint, { routeType: "endpoint", request, locals });
  };
}
