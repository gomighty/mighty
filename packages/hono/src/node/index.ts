import { createMiddleware } from "../middleware";
import type { MightyMiddlewareHandler } from "../types";
import { createInstance, type MightyHonoOptions } from "./instance";

export { MightyConnectionError } from "@gomighty/core";
export { shared } from "../shared";
export type { MightyHonoRenderRequest, MightyMiddlewareHandler, SharedContext } from "../types";
export type { MightyHonoOptions };

export function mighty(options?: MightyHonoOptions): MightyMiddlewareHandler {
  const ready = createInstance(options).then(
    (instance) => ({ middleware: createMiddleware(instance) }),
    (error: unknown) => ({ error }),
  );

  return async (c, next) => {
    const result = await ready;
    if ("error" in result) throw result.error;
    return result.middleware(c, next);
  };
}
