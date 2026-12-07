import { AsyncLocalStorage } from "node:async_hooks";

import type { MightyContext } from "#/types";

export class MightyContextError extends Error {
  name = "MightyContextError";
}

// A render can load this module more than once: from Node, from Vite's SSR runner in dev,
// and from Astro's server bundle in production. Every copy must use the same store.
const STORE_KEY = Symbol.for("@gomighty/core/context");
const globalWithStore = globalThis as typeof globalThis & {
  [STORE_KEY]?: AsyncLocalStorage<MightyContext>;
};
const asyncLocalStorage = (globalWithStore[STORE_KEY] ??= new AsyncLocalStorage<MightyContext>());

export async function runInContext<CallbackReturnType>(
  context: MightyContext,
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
