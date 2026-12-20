import type { AsyncLocalStorage } from "node:async_hooks";

import type { MightyContext } from "#/types";

export const STORE_KEY: unique symbol = Symbol.for("@gomighty/core/context");
export const globalWithStore = globalThis as typeof globalThis & {
  [STORE_KEY]?: AsyncLocalStorage<MightyContext>;
};
