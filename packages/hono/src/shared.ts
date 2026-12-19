import { getContext } from "@gomighty/core/context/read";

import type { SharedContext } from "./types";

export function shared(): SharedContext {
  // oxlint-disable-next-line typescript/no-unnecessary-type-assertion
  return getContext() as SharedContext;
}
