import type { MightyRenderResult } from "#/types";

export type RenderResult = MightyRenderResult | Error;
export type AssetResult = Response | { viteUrl: string } | undefined | Error;
