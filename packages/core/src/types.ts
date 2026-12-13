import type { AstroInlineConfig } from "astro";

/** HTTP statuses Mighty renders with. */
export type MightyRenderStatus = 200 | 404 | 500;

export type MightyBuildOptions = {
  /**
   * The Astro inline configuration to use.
   *
   * Astro configuration files (e.g. `astro.config.ts`) under the project root (specified by the `root` option) will be merged with this configuration and the Mighty default configuration.
   *
   * @see https://docs.astro.build/en/reference/programmatic-reference/#astroinlineconfig
   */
  config?: AstroInlineConfig;
};

export type MightyServerOptions = MightyBuildOptions &
  (
    | { mode: "production"; assetOrigin?: never }
    | {
        mode: "development";
        /** Origin serving development assets. Defaults to root-relative URLs. */
        assetOrigin?: string;
      }
  );

export type MightyRenderRequest = {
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
   * An object containing additional request data.
   *
   * This can be used to pass shared data that you want to pass to all components, or backend-related info (e.g. user data).
   */
  context?: Record<string, unknown>;
  /** @default true */
  partial?: boolean;
};

type HtmlResult = { status: MightyRenderStatus; content: string };

export type MightyRenderResult = HtmlResult | { redirectTo: string };

/**
 * A ready-to-use server returned by `createMighty`. Reuse it across requests.
 * Check `mode` before forwarding development asset requests.
 */
export type MightyServer = {
  /** Call on backend shutdown to release development resources. A no-op in production. */
  stop: () => Promise<void>;
} & (
  | {
      mode: "development";
      /**
       * Returns HTML for both on-demand and prerendered pages, or a 404 for an unknown page.
       * If rendering fails, the promise resolves with a 500 and the development overlay
       * or rejects when the overlay is disabled.
       */
      render: (request: MightyRenderRequest) => Promise<HtmlResult>;
      /**
       * Handles GET requests under `/__mighty__` and at `/__open-in-editor`.
       * Return the response directly, including 404s for missing assets. Continue
       * to the backend router when the result is `undefined`.
       */
      handleAssetRequest: (request: Request) => Promise<Response | undefined>;
    }
  | {
      mode: "production";
      /**
       * Returns HTML for an on-demand page or a 404 for an unknown page.
       * For a prerendered page, redirect the browser to the built file at `redirectTo`.
       * Render errors reject the promise.
       */
      render: (request: MightyRenderRequest) => Promise<MightyRenderResult>;
    }
);

export type MightyContext = Record<string, unknown>;
