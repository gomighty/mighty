import { createDevelopmentServer } from "./dev";
import { createProductionServer } from "./start";
import type { MightyServer, MightyServerOptions } from "./types";

export * from "./build";
export * from "./context";
export { renderHead } from "./render-request/head";
export type * from "./types";

export function createMighty<Mode extends MightyServerOptions["mode"]>(
  options: MightyServerOptions & { mode: Mode },
): Promise<Extract<MightyServer, { mode: Mode }>>;
export async function createMighty(options: MightyServerOptions) {
  return options.mode === "development"
    ? createDevelopmentServer(options.config, options.assetOrigin)
    : createProductionServer(options.config);
}
