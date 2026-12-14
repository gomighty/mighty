import { createMighty, type MightyInstance, type MightyOptions } from "@gomighty/core";

export type MightyHonoOptions = Partial<MightyOptions>;

export function createInstance(options: MightyHonoOptions = {}): Promise<MightyInstance> {
  const mode =
    options.mode ?? (process.env.NODE_ENV === "development" ? "development" : "production");
  const config = { root: "./astro", ...options.config };
  return createMighty(
    mode === "development" ? { mode, config, assetOrigin: options.assetOrigin } : { mode, config },
  );
}
