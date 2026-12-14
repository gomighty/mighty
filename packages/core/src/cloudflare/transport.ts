import type { MightyRenderResult } from "#/types";

export type Reply =
  | { result: MightyRenderResult }
  | { error: Pick<Error, "name" | "message" | "stack"> };
