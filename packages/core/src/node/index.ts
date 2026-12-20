import { createDevelopmentInstance } from "./dev";
import { createProductionInstance } from "./production";
import type { MightyInstance, MightyOptions } from "./types";

export type { MightyInstance, MightyOptions };

export function createMighty<Mode extends MightyOptions["mode"]>(
  options: MightyOptions & { mode: Mode },
): Promise<Extract<MightyInstance, { mode: Mode }>>;
export async function createMighty(options: MightyOptions) {
  return options.mode === "development"
    ? createDevelopmentInstance(options.config, options.assetOrigin)
    : createProductionInstance(options.config);
}
