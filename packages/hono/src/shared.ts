import { getContext, type SharedContext } from "@gomighty/core/context";

export function shared(): SharedContext {
  return getContext();
}
