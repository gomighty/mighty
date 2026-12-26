import type { MightyRenderRequest } from "@gomighty/core";
import type { MiddlewareHandler } from "hono";

export type MightyHonoRenderRequest<Props extends object = Record<string, unknown>> = Omit<
  MightyRenderRequest<Props>,
  "context"
>;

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
    <Props extends object>(req: MightyHonoRenderRequest<Props>): Promise<Response>;
  }
}

export type MightyMiddlewareHandler = MiddlewareHandler<{
  Variables: {
    share: (data: Partial<SharedContext>) => void;
  };
}>;
