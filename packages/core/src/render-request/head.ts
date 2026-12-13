import type { RouteInfo } from "astro";
import { defaultTreeAdapter, html, parse, parseFragment, serialize, serializeOuter } from "parse5";

import type { MightyPartialResult } from "#/types";

/** Combine partials in document order, keeping the first occurrence of each head asset. */
export function renderHead(...partials: MightyPartialResult[]): string {
  return [...new Set(partials.flatMap(({ head }) => head))].join("");
}

export function tag(tagName: string, properties: Record<string, string>, content = ""): string {
  const attrs = Object.entries(properties).map(([name, value]) => ({ name, value }));
  const element = defaultTreeAdapter.createElement(tagName, html.NS.HTML, attrs);
  if (content) defaultTreeAdapter.insertText(element, content);
  return serializeOuter(element);
}

export function headAssets(route: RouteInfo, assetUrl: (path: string) => string): string[] {
  const tags = route.styles.map((style) =>
    style.type === "inline"
      ? tag("style", { type: "text/css" }, style.content)
      : tag("link", { rel: "stylesheet", href: assetUrl(style.src) }),
  );
  for (const script of route.scripts) {
    if ("stage" in script) {
      if (script.stage === "head-inline") tags.push(tag("script", {}, script.children));
    } else if (script.type === "external") {
      tags.push(tag("script", { type: "module", src: assetUrl(script.value) }));
    } else {
      tags.push(tag("script", { type: "module" }, script.value));
    }
  }
  return tags;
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
