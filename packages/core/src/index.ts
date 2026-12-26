import type { MightyInstance, MightyOptions } from "./types.ts";

export { getContext, MightyContextError } from "./context.ts";
export { renderHead } from "./render-request/renderHead.ts";
export type {
  MightyContext,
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
export async function createMighty({ mode, config, assetOrigin }: MightyOptions) {
  if (mode === "development") {
    const { createDevelopmentInstance } = await import("./development/index.ts");
    return createDevelopmentInstance(config, assetOrigin);
  }

  const { createProductionInstance } = await import("./production.ts");
  return createProductionInstance(config);
}
