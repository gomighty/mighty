import type { MightyRenderRequest, MightyServerOptions } from "@gomighty/core";
import type { MiddlewareHandler } from "hono";

export type MightyHonoOptions = Partial<MightyServerOptions>;
export type MightyHonoRenderRequest = Omit<MightyRenderRequest, "context">;

/**
 * The shared context your Hono app passes to every component.
 *
 * Declare its shape once by augmenting this interface:
 *
 * @example
 * declare module "@gomighty/hono" {
 *   interface SharedContext {
 *     user: { id: number; name: string } | null;
 *   }
 * }
 *
 * export {};
 */
export interface SharedContext {}

declare module "hono" {
  interface ContextRenderer {
    (req: MightyHonoRenderRequest): Promise<Response>;
  }
}

export type MightyMiddlewareHandler = MiddlewareHandler<{
  Variables: {
    share: (data: Partial<SharedContext>) => void;
  };
}>;
