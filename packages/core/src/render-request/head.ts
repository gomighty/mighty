import type { SSRElement } from "astro";
import { defaultTreeAdapter, html, parse, parseFragment, serialize, serializeOuter } from "parse5";

import type { MightyPartialResult } from "#/types";

/** Combine partials in document order, keeping the first occurrence of each head asset. */
export function renderHead(...partials: MightyPartialResult[]): string {
  return [...new Set(partials.flatMap(({ head }) => head))].join("");
}

export function serializeStylesheet({ props, children }: SSRElement): string {
  const tagName = props.rel === "stylesheet" ? "link" : "style";
  const attrs = Object.entries(props).map(([name, value]) => ({ name, value }));
  const element = defaultTreeAdapter.createElement(tagName, html.NS.HTML, attrs);
  if (children) defaultTreeAdapter.insertText(element, children);
  return serializeOuter(element);
}

export function renderDocument(result: MightyPartialResult): string {
  const document = parse(result.content);
  const root = document.childNodes.find((node) => "tagName" in node);
  const head = root?.childNodes.find((node) => "tagName" in node);
  if (head?.tagName !== "head") throw new Error("Missing document head");

  const assets = parseFragment(renderHead(result));
  for (const asset of assets.childNodes) defaultTreeAdapter.appendChild(head, asset);
  const hasDoctype = document.childNodes.some((node) => node.nodeName === "#documentType");
  return (hasDoctype ? "" : "<!DOCTYPE html>") + serialize(document);
}
