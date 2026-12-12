import type { MiddlewareHandler } from "hono";

export type MightyHonoRenderRequest = {
  /**
   * The path of the page to render, relative to the pages directory and without the `.astro` extension.
   *
   * @example "posts/index"
   */
  component: string;
  /**
   * An object containing the props to pass to the Astro component.
   */
  props?: Record<string, unknown>;
  /**
   * Whether to render the component as a partial (fragment) or a full page.
   *
   * @default true
   */
  partial?: boolean;
};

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
