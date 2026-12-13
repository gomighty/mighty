import { createMightyMiddleware } from "./middleware";
import type { MightyHonoOptions, MightyMiddlewareHandler } from "./types";

export function mighty(options?: MightyHonoOptions): MightyMiddlewareHandler {
  return createMightyMiddleware(options).middleware;
}
