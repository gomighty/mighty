import { dispatchAssetRequest, type AssetHandlers } from "#/asset-request/handler";

import type { MightyInstance } from "./types";

export function createAssetHandler(
  handlers: AssetHandlers<Response | undefined>,
): MightyInstance["handleAssetRequest"] {
  return async (request) => {
    if (request.method !== "GET" && request.method !== "HEAD") return undefined;
    return dispatchAssetRequest(request, handlers);
  };
}
