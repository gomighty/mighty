import { toFetchResponse, toReqRes } from "fetch-to-node";
import type { Connect, Plugin } from "vite";

export const ASSET_MOUNT = "/__mighty__";

export const assetMiddleware: Plugin = {
  name: "mighty:assets",
  configureServer: {
    // Vite runs post-hooks after its asset middleware. Run ours before Astro's page handlers.
    order: "pre",
    handler(server) {
      return () => {
        server.middlewares.use((_req, res) => {
          res.statusCode = 404;
          res.end();
        });
      };
    },
  },
};

export async function handleAssetRequest(
  middleware: Connect.Server,
  request: Request,
): Promise<Response | undefined> {
  if (request.method !== "GET") return undefined;
  const url = new URL(request.url);
  const { pathname } = url;
  if (pathname.startsWith("/@fs/")) {
    url.pathname = ASSET_MOUNT + pathname;
    request = new Request(url, request);
  } else if (
    pathname !== ASSET_MOUNT &&
    !pathname.startsWith(`${ASSET_MOUNT}/`) &&
    pathname !== "/__open-in-editor"
  ) {
    return undefined;
  }

  const { req, res } = toReqRes(request);
  return new Promise<Response>((resolve, reject) => {
    middleware(req, res, (error: unknown) => {
      if (error) reject(error);
      // Vite logs transform errors and calls next() without the error in middleware mode.
      else resolve(new Response(null, { status: 500 }));
    });
    void toFetchResponse(res).then(resolve, reject);
  });
}
