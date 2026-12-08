import type { MightyContext } from "#/types";

import { asyncLocalStorage } from "./store";

export class MightyContextError extends Error {
  name = "MightyContextError";
}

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
