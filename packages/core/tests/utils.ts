import { parse } from "node-html-parser";

type Query = { html: string; tag: string };

export function getContentFromMatchingTags({ html, tag }: Query): string[] {
  return parse(html)
    .querySelectorAll(tag)
    .map((element) => element.innerHTML);
}

export function getMatchingTags({ html, tag }: Query): { properties: Record<string, string> }[] {
  return parse(html)
    .querySelectorAll(tag)
    .map((element) => ({ properties: element.attributes }));
}
