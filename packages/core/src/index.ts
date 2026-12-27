import { createDevelopmentInstance } from "./development/index.ts";
import { createProductionInstance } from "./production.ts";
import type { MightyInstance, MightyOptions } from "./types.ts";

export { getContext, MightyContextError } from "./context.ts";
export type {
  MightyContext,
  MightyHead,
  MightyHeadElement,
  MightyInstance,
  MightyOptions,
  MightyPartialResult,
  MightyProps,
  MightyRenderRequest,
  MightyRenderResult,
  MightyRenderStatus,
} from "./types.ts";

export function createMighty<Mode extends MightyOptions["mode"]>(
  options: MightyOptions & { mode: Mode },
): Promise<Extract<MightyInstance, { mode: Mode }>>;
export async function createMighty(options: MightyOptions) {
  return options.mode === "development"
    ? createDevelopmentInstance(options.config, options.assetOrigin)
    : createProductionInstance(options.config);
}
