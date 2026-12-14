import { AsyncLocalStorage } from "node:async_hooks";

import type { MightyContext } from "#/types";

import { globalWithStore, STORE_KEY } from "./store";

export { getContext, MightyContextError } from "./read";

const asyncLocalStorage = (globalWithStore[STORE_KEY] ??= new AsyncLocalStorage<MightyContext>());

export async function runInContext<CallbackReturnType>(
  context: MightyContext,
  callback: () => Promise<CallbackReturnType>,
): Promise<CallbackReturnType> {
  return asyncLocalStorage.run(context, callback);
}
