import type { RouteInfo } from "astro";
import type { Element } from "hast";
import { toHtml } from "hast-util-to-html";
import { parse, defaultTreeAdapter } from "parse5";

import type { MightyPartialResult } from "#/types";

/** Combine partials in document order, keeping the first occurrence of each head asset. */
export function renderHead(...partials: MightyPartialResult[]): string {
  return [...new Set(partials.flatMap(({ head }) => head))].join("");
}

export function tag(tagName: string, properties: Element["properties"], content = ""): string {
  return toHtml({
    type: "element",
    tagName,
    properties,
    children: content ? [{ type: "text", value: content }] : [],
  });
}

export function headAssets(route: RouteInfo, assetUrl: (path: string) => string): string[] {
  const tags = route.styles.map((style) =>
    style.type === "inline"
      ? tag("style", { type: "text/css" }, style.content)
      : tag("link", { rel: ["stylesheet"], href: assetUrl(style.src) }),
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

export function renderDocument(html: string, assets: string): string {
  const tree = parse(html, { sourceCodeLocationInfo: true });
  const doctype = tree.childNodes.find((node) =>
    defaultTreeAdapter.isDocumentTypeNode(node),
  )?.sourceCodeLocation;
  const root = tree.childNodes.find((node) => defaultTreeAdapter.isElementNode(node));
  const elements = root?.childNodes.filter((node) => defaultTreeAdapter.isElementNode(node));
  const head = elements?.find((node) => node.tagName === "head");
  const body = elements?.find((node) => node.tagName === "body")?.sourceCodeLocation;
  const document = root?.sourceCodeLocation;

  const start = doctype?.endOffset ?? 0;
  const end = document?.endTag?.startOffset ?? html.length;
  const headStart = document?.startTag?.endOffset ?? start;
  const headEnd =
    head?.sourceCodeLocation?.endTag?.startOffset ??
    head?.childNodes.at(-1)?.sourceCodeLocation?.endOffset ??
    head?.sourceCodeLocation?.startTag?.endOffset ??
    headStart;
  const bodyStart = head?.sourceCodeLocation?.endTag?.endOffset ?? headEnd;
  return [
    doctype ? html.slice(0, start) : "<!DOCTYPE html>",
    document ? html.slice(start, headStart) : "<html>",
    head?.sourceCodeLocation ? "" : "<head>",
    html.slice(headStart, headEnd),
    assets,
    "</head>",
    body ? "" : "<body>",
    html.slice(bodyStart, end),
    body?.endTag ? "" : "</body>",
    document?.endTag ? html.slice(end) : "</html>",
  ].join("");
}
