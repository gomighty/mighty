import type { AstroInlineConfig } from "astro";

export type MightyProps = Record<string, unknown>;
export type MightyContext = Record<string, unknown>;

/** HTTP statuses Mighty renders with. */
export type MightyRenderStatus = 200 | 404 | 500;

export type MightyRenderRequest = {
  /**
   * The path of the page to render, relative to the pages directory and without the `.astro` extension.
   *
   * @example "posts/index"
   */
  page: string;
  /**
   * An object containing the props to pass to the Astro page.
   */
  props?: MightyProps;
  /**
   * An object containing additional request data.
   *
   * This can be used to pass shared data that you want to pass to all components, or backend-related info (e.g. user data).
   */
  context?: MightyContext;
  /**
   * Render an on-demand page as a fragment with separate head assets.
   *
   * @default false
   */
  partial?: boolean;
};

export type MightyHeadElement = {
  props: Record<string, string>;
  children: string;
};

export type MightyHead = {
  styles: MightyHeadElement[];
  scripts: MightyHeadElement[];
};

export type MightyPartialResult = {
  status: 200;
  content: string;
  head: MightyHead;
};

export type NotFound = { status: 404; content: string };
export type Page = { status: 200; content: string };
export type Overlay = { status: 500; content: string };

export type MightyRenderResult = Page | MightyPartialResult | NotFound | Overlay;

export type BuildPage = { kind: "prerendered"; file: string } | { kind: "onDemand" };
export type PageKind = BuildPage["kind"];
export type BuildMetadata = {
  base: string;
  serverEntry: string;
  pages: Record<string, BuildPage>;
};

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
  render: <Partial extends boolean = false>(
    request: MightyRenderRequest & { partial?: Partial },
  ) => Promise<Partial extends true ? MightyPartialResult | NotFound : Page | NotFound | Overlay>;
};

export type ProductionInstance = Instance & {
  mode: "production";
  /**
   * Returns HTML for both on-demand and prerendered pages, or a 404 for an unknown page.
   * Render errors reject the promise.
   */
  render: <Partial extends boolean = false>(
    request: MightyRenderRequest & { partial?: Partial },
  ) => Promise<Partial extends true ? MightyPartialResult | NotFound : Page | NotFound>;
};

export type MightyInstance = DevelopmentInstance | ProductionInstance;
