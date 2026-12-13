import { createDevelopmentServer } from "./dev";
import { createProductionServer } from "./start";
import type { MightyServer, MightyServerOptions } from "./types";

export * from "./build";
export * from "./context";
export type * from "./types";

export async function createMighty(options: MightyServerOptions): Promise<MightyServer> {
  return options.mode === "development"
    ? createDevelopmentServer(options.config, options.assetOrigin)
    : createProductionServer(options.config);
}
