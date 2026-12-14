import type { MightyContext } from "#/types";

import { globalWithStore, STORE_KEY } from "./store";

export class MightyContextError extends Error {
  name = "MightyContextError";
}

/**
 * Gets the shared context for the current request.
 */
export function getContext(): MightyContext {
  const store = globalWithStore[STORE_KEY]?.getStore();
  if (!store) {
    throw new MightyContextError(
      "No context found. Are you trying to access the context in a prerendered page?",
    );
  }
  return store;
}
