import type { SSRManifest } from "astro";
import { experimental_AstroContainer as AstroContainer } from "astro/container";

import { IMAGE_ROUTE, imageRoute } from "./paths";

export type ImageRuntime = {
  manifest: SSRManifest;
  base: string;
  locals?: App.Locals;
};

export async function handleImageRequest(
  request: Request,
  { manifest, base, locals }: ImageRuntime,
): Promise<Response | undefined> {
  const path = base.replace(/\/$/, "") + imageRoute(manifest.trailingSlash);
  if (new URL(request.url).pathname !== path) return undefined;

  const route = manifest.routes.find(
    ({ routeData }) =>
      routeData.origin === "internal" &&
      routeData.type === "endpoint" &&
      routeData.route === IMAGE_ROUTE,
  );
  if (!route) return undefined;
  const load = manifest.pageMap?.get(route.routeData.component);
  if (!load) throw new Error(`Missing image endpoint module for ${route.routeData.component}`);
  const endpoint = await (await load()).page();
  const container = await AstroContainer.create({
    manifest: { ...manifest, routes: [], middleware: undefined },
  });
  // @ts-expect-error Endpoint modules export HTTP methods instead of a page factory.
  return container.renderToResponse(endpoint, { routeType: "endpoint", request, locals });
}
