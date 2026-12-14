import type { MightyBuildOptions } from "#/build/index";
import type {
  MightyRenderRequest,
  MightyPartialResult,
  Page,
  NotFound,
  Overlay,
  Redirect,
} from "#/types";

export type MightyOptions = MightyBuildOptions &
  (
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

export type DevelopmentInstance = {
  stop: () => Promise<void>;
  mode: "development";
  /**
   * Returns HTML for both on-demand and prerendered pages, or a 404 for an unknown page.
   * Partial requests reject on failure. For full pages, failures return a 500 with the development overlay
   * or reject when the overlay is disabled.
   */
  render: Render<Page | NotFound | Overlay>;
  /**
   * Handles GET requests under `/__mighty__` and `/@fs/` and at `/__open-in-editor`.
   * Forward `/@fs/` from the page's origin even when using a separate `assetOrigin`.
   * Return the response directly, including 404s for missing assets. Continue
   * to the backend router when the result is `undefined`.
   */
  handleAssetRequest: (request: Request) => Promise<Response | undefined>;
};

export type ProductionInstance = {
  stop: () => Promise<void>;
  mode: "production";
  /**
   * Returns HTML for an on-demand page or a 404 for an unknown page.
   * For a prerendered page, redirect the browser to the built file at `redirectTo`.
   * Render errors reject the promise.
   */
  render: Render<Page | NotFound | Redirect>;
};

export type MightyInstance = DevelopmentInstance | ProductionInstance;
