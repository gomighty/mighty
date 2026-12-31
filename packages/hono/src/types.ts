import type { MightyRenderRequest, MightyRenderResult } from "@gomighty/core";
import type { MiddlewareHandler } from "hono";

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
    renderRaw: <Partial extends boolean = false>(
      request: MightyHonoRenderRequest & { partial?: Partial },
    ) => Promise<MightyRenderResult<Partial>>;
    share: (data: Partial<SharedContext>) => void;
  };
}>;
