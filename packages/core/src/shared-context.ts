import { AsyncLocalStorage } from "node:async_hooks";

import type { MightyContext } from "#src/types";

const STORE_KEY: unique symbol = Symbol.for("@gomighty/core/context");
const globalWithStore = globalThis as typeof globalThis & {
  [STORE_KEY]?: AsyncLocalStorage<MightyContext>;
};

const storage = (globalWithStore[STORE_KEY] ??= new AsyncLocalStorage<MightyContext>());

export function runInContext<T>(context: MightyContext, render: () => T): T {
  return storage.run(context, render);
}

export class MightyContextError extends Error {
  name = "MightyContextError";
}

/**
 * Gets the shared context for the current request.
 */
export function getContext(): MightyContext {
  const store = storage.getStore();
  if (!store) {
    throw new MightyContextError(
      "No context found. Are you trying to access the context in a prerendered page?",
    );
  }
  return store;
}
