/// <reference types="@cloudflare/workers-types" />

interface ImportMeta {
  readonly env: { readonly DEV: boolean };
}

declare module "virtual:mighty-dev" {
  export const port: number;
  export const overlay: boolean;
}
