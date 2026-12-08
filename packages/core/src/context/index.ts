import { AsyncLocalStorage } from "node:async_hooks";

import type { MightyContext } from "#/types";

export class MightyContextError extends Error {
  name = "MightyContextError";
}

const STORE_KEY = Symbol.for("@gomighty/core/context");
const globalWithStore = globalThis as typeof globalThis & {
  [STORE_KEY]?: AsyncLocalStorage<MightyContext | undefined>;
};
const asyncLocalStorage = (globalWithStore[STORE_KEY] ??= new AsyncLocalStorage<
  MightyContext | undefined
>());

export async function runInContext<CallbackReturnType>(
  context: MightyContext | undefined,
  callback: () => Promise<CallbackReturnType>,
): Promise<CallbackReturnType> {
  return asyncLocalStorage.run(context, callback);
}

/**
 * Gets the shared context for the current request.
 */
export function getContext(): MightyContext {
  const store = asyncLocalStorage.getStore();
  if (!store) {
    throw new MightyContextError(
      "No context found. Are you trying to access the context in a prerendered page?",
    );
  }
  return store;
}
