/// <reference types="@cloudflare/workers-types" />

interface ImportMeta {
  readonly env: { readonly DEV: boolean };
}

declare module "virtual:mighty-dev" {
  export const origin: string;
  export const overlay: boolean;
}

declare module "mighty-build" {
  import type { BuildMetadata } from "#/types";
  const metadata: BuildMetadata | null;
  export default metadata;
}
