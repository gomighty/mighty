import type { Element } from "hast";
import { fromHtml } from "hast-util-from-html";
import { select } from "hast-util-select";
import { toHtml } from "hast-util-to-html";

export function injectTagsIntoHead(result: string, children: Element[], fragment: boolean): string {
  const tree = fromHtml(result, { fragment });
  const head = select("head", tree);
  // The parser synthesizes a <head> for full documents; only inject into one present in the source.
  if (!head?.position) {
    return result;
  }
  head.children.push(...children);
  return toHtml(tree, { upperDoctype: true });
}
