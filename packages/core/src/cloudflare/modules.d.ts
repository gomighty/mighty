/// <reference types="@cloudflare/workers-types" />

interface ImportMeta {
  readonly env: { readonly DEV: boolean; readonly BASE_URL: string };
}

declare module "virtual:mighty-dev" {
  export const origin: string;
  export const overlay: boolean;
}
