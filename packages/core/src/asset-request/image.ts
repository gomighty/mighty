import type { SSRManifest } from "astro";

import { IMAGE_ROUTE } from "./paths.ts";

type ImageHandler = (request: Request) => Promise<Response | undefined>;

export async function createImageHandler(manifest: SSRManifest): Promise<ImageHandler> {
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
  if (!load) throw new Error(`Missing image endpoint module for ${component}`);
  const endpoint = await (await load()).page();

  return async (request) => {
    if (new URL(request.url).pathname !== path) return undefined;
    request.signal.throwIfAborted();
    const { experimental_AstroContainer: AstroContainer } = await import("astro/container");
    const container = await AstroContainer.create({
      manifest: { ...manifest, routes: [], middleware: undefined },
    });
    request.signal.throwIfAborted();
    // @ts-expect-error Endpoint modules export HTTP methods instead of a page factory.
    return container.renderToResponse(endpoint, { routeType: "endpoint", request });
  };
}
