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

export type MightyServer = {
  stop: () => Promise<void>;
} & (
  | {
      mode: "development";
      render: (request: MightyRenderRequest) => Promise<HtmlResult>;
      /** Returns undefined for requests that belong to the backend. */
      handleAssetRequest: (request: Request) => Promise<Response | undefined>;
    }
  | {
      mode: "production";
      render: (request: MightyRenderRequest) => Promise<MightyRenderResult>;
    }
);

export type MightyContext = Record<string, unknown>;
