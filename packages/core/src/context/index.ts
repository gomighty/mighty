import { AsyncLocalStorage } from "node:async_hooks";

import type { MightyContext } from "#/types";

export class MightyContextError extends Error {
  name = "MightyContextError";
}

/**
 * The shared context your backend passes to every component.
 *
 * Declare its shape once by augmenting this interface:
 *
 * @example
 * declare module "@gomighty/core" {
 *   interface SharedContext {
 *     user: { id: number; name: string } | null;
 *   }
 * }
 *
 * export {};
 */
export interface SharedContext {}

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
export function getContext(): SharedContext {
  const store = asyncLocalStorage.getStore();
  if (!store) {
    throw new MightyContextError(
      "No context found. Are you trying to access the context in a prerendered page?",
    );
  }
  // oxlint-disable-next-line typescript/no-unnecessary-type-assertion
  return store as SharedContext;
}
