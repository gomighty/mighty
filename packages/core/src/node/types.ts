import type { AstroInlineConfig } from "astro";

import type {
  MightyRenderRequest,
  MightyPartialResult,
  Page,
  NotFound,
  Overlay,
  Redirect,
} from "#/types";

export type MightyOptions = { config?: AstroInlineConfig } & (
  | { mode: "production"; assetOrigin?: never }
  | {
      mode: "development";
      /**
       * Origin for development assets under `/__mighty__`. Defaults to root-relative URLs.
       * Imported image URLs stay under `/@fs/` on the page's origin.
       */
      assetOrigin?: string;
    }
);

type Render<FullPageResult> = <
  Props extends object,
  Context extends object,
  Partial extends boolean = false,
>(
  request: MightyRenderRequest<Props, Context> & { partial?: Partial },
) => Promise<Partial extends true ? MightyPartialResult | NotFound : FullPageResult>;

type Instance = {
  stop: () => Promise<void>;
  /** Return handled responses, including errors, and continue backend routing on undefined. */
  handleAssetRequest: (request: Request) => Promise<Response | undefined>;
};

export type DevelopmentInstance = Instance & {
  mode: "development";
  /**
   * Returns HTML for both on-demand and prerendered pages, or a 404 for an unknown page.
   * Partial requests reject on failure. For full pages, failures return a 500 with the development overlay
   * or reject when the overlay is disabled.
   */
  render: Render<Page | NotFound | Overlay>;
};

export type ProductionInstance = Instance & {
  mode: "production";
  /**
   * Returns HTML for an on-demand page or a 404 for an unknown page.
   * For a prerendered page, redirect the browser to the built file at `redirectTo`.
   * Render errors reject the promise.
   */
  render: Render<Page | NotFound | Redirect>;
};

export type MightyInstance = DevelopmentInstance | ProductionInstance;
