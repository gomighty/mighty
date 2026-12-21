/// <reference types="@cloudflare/workers-types" />

interface ImportMeta {
  readonly env: { readonly DEV: boolean };
}

declare module "virtual:mighty-dev" {
  export const origin: string;
  export const overlay: boolean;
}

declare module "mighty-pages" {
  import type { PageRegistry } from "#/render-request/resolveRenderRequest";
  const registry: PageRegistry | null;
  export default registry;
}
