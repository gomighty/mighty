type RegisteredPage = { kind: "prerendered"; file: string } | { kind: "onDemand" };
export type PageKind = RegisteredPage["kind"];
export type PageRegistry = Record<string, RegisteredPage>;

export type BuildMetadata = {
  pages: PageRegistry;
  imageEndpoint: string;
};

/** HTTP statuses Mighty renders with. */
export type MightyRenderStatus = 200 | 404 | 500;

export type MightyRenderRequest<
  Props extends object = JsonRecord,
  Context extends object = JsonRecord,
> = {
  /**
   * The path of the page to render, relative to the pages directory and without the `.astro` extension.
   *
   * @example "posts/index"
   */
  component: string;
  /**
   * An object containing the props to pass to the Astro component.
   */
  props?: JsonObject<Props>;
  /**
   * An object containing additional request data.
   *
   * This can be used to pass shared data that you want to pass to all components, or backend-related info (e.g. user data).
   */
  context?: JsonObject<Context>;
  /**
   * Render an on-demand page as a fragment with separate head assets.
   *
   * @default false
   */
  partial?: boolean;
};

export type MightyPartialResult = {
  status: 200;
  content: string;
  /** One serialized tag per head asset, in document order. */
  head: readonly string[];
};

export type NotFound = { status: 404; content: string };
export type Page = { status: 200; content: string };
export type Overlay = { status: 500; content: string };

export type MightyRenderResult = Page | MightyPartialResult | NotFound | Overlay;

type JsonValue = string | number | boolean | null | JsonValue[] | JsonRecord;
export type JsonRecord = { [key: string]: JsonValue };

type JsonObject<T> = T &
  (T extends readonly unknown[] | ((...args: never[]) => unknown)
    ? never
    : { [K in keyof T]: JsonCompatible<T[K]> });
type JsonCompatible<T> = T extends JsonValue
  ? T
  : T extends (...args: never[]) => unknown
    ? never
    : T extends object
      ? { [K in keyof T]: JsonCompatible<T[K]> }
      : never;

export type MightyContext = JsonRecord;
