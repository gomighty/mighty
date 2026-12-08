import { AsyncLocalStorage } from "node:async_hooks";

import type { MightyContext } from "#/types";

const STORE_KEY = Symbol.for("@gomighty/core/context");
const globalWithStore = globalThis as typeof globalThis & {
  [STORE_KEY]?: AsyncLocalStorage<MightyContext>;
};
export const asyncLocalStorage: AsyncLocalStorage<MightyContext> = (globalWithStore[STORE_KEY] ??=
  new AsyncLocalStorage<MightyContext>());

export function runOutsideContext<CallbackReturnType>(
  callback: () => Promise<CallbackReturnType>,
): Promise<CallbackReturnType> {
  return asyncLocalStorage.exit(callback);
}
