import { toFetchResponse, toReqRes } from "fetch-to-node";
import type { Connect } from "vite";

export async function serveViteAsset(
  middleware: Connect.Server,
  request: Request,
): Promise<Response | undefined> {
  if (request.method !== "GET") return undefined;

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
