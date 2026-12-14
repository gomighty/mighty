import { handleAssetRequest, render } from "@gomighty/core/cloudflare/client";

import { createMiddleware } from "./middleware";
import type { MightyMiddlewareHandler } from "./types";

export { MightyConnectionError } from "@gomighty/core/cloudflare/client";
export { shared } from "./shared";
export type { MightyHonoRenderRequest, MightyMiddlewareHandler, SharedContext } from "./types";

export function mighty(): MightyMiddlewareHandler {
  return createMiddleware({ render, handleAssetRequest });
}
