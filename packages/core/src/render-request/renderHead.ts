import type { MightyPartialResult } from "#/types";

/** Combine partials in document order, keeping the first occurrence of each head asset. */
export function renderHead(...partials: MightyPartialResult[]): string {
  const tags = new Set<string>();
  for (const { head } of partials) {
    for (let i = 0; i < head.length; i++) {
      const tag = head[i];
      if (tag !== undefined) tags.add(tag);
    }
  }
  return [...tags].join("");
}
