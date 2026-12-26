import type { RouteInfo } from "astro";
import { defaultTreeAdapter, html, parse, parseFragment, serialize, serializeOuter } from "parse5";
import type { DevStyle } from "virtual:astro:dev-css-all";

import type { MightyPartialResult } from "#/types";

/** Combine partials in document order, keeping the first occurrence of each head asset. */
export function renderHead(...partials: MightyPartialResult[]): string {
  return [...new Set(partials.flatMap(({ head }) => head))].join("");
}

function serializeHeadTag(
  tagName: "link" | "script" | "style",
  attributes: Record<string, string>,
  content = "",
): string {
  const attrs = Object.entries(attributes).map(([name, value]) => ({ name, value }));
  const element = defaultTreeAdapter.createElement(tagName, html.NS.HTML, attrs);
  if (content) defaultTreeAdapter.insertText(element, content);
  return serializeOuter(element);
}

// Avoid tokenizing a large plain-text prop one character at a time. Bound the
// surrounding markup so a failed attempt with source locations stays cheap.
function parseLargeTextDocument(content: string) {
  if (content.length < 64 * 1024) return null;

  const margin = 8 * 1024;
  const start = content.lastIndexOf(">", margin - 1) + 1;
  const end = content.indexOf("<", margin);
  if (!start || end < content.length - margin) return null;

  // Keep a non-whitespace character to trigger the same tree construction.
  // Leave markup, references and characters subject to preprocessing to parse5.
  const text = content.slice(start, end);
  const sample = /^\S/u.exec(text)?.[0];
  if (
    !sample ||
    text.includes("<") ||
    text.includes("&") ||
    text.includes("\r") ||
    text.includes("\0") ||
    !text.isWellFormed()
  )
    return null;

  const document = parse(content.slice(0, start) + sample + content.slice(end), {
    sourceCodeLocationInfo: true,
  });
  // ">" and "<" can also occur in attributes or comments. Only restore an
  // actual text node bracketed by the element's own start and end tags.
  const pending = [...document.childNodes];
  for (const node of pending) {
    if (!("tagName" in node)) continue;
    const location = node.sourceCodeLocation;
    const child = node.childNodes[0];
    if (
      location?.startTag?.endOffset === start &&
      location.endTag?.startOffset === start + sample.length &&
      child &&
      "value" in child &&
      child.value === sample &&
      child.sourceCodeLocation?.startOffset === start
    ) {
      child.value = text;
      return document;
    }
    pending.push(...node.childNodes);
  }
  return null;
}

export function renderDocument(result: MightyPartialResult): string {
  const document = parseLargeTextDocument(result.content) ?? parse(result.content);
  const root = document.childNodes.find((node) => "tagName" in node);
  const head = root?.childNodes.find((node) => "tagName" in node);
  if (head?.tagName !== "head") throw new Error("Missing document head");

  const assets = parseFragment(renderHead(result));
  for (const asset of assets.childNodes) defaultTreeAdapter.appendChild(head, asset);
  const hasDoctype = document.childNodes.some((node) => node.nodeName === "#documentType");
  return (hasDoctype ? "" : "<!DOCTYPE html>") + serialize(document);
}

export function collectHead(
  route: Pick<RouteInfo, "styles" | "scripts">,
  assetUrl: (file: string) => string,
  devStyles?: Iterable<DevStyle>,
): string[] {
  const head = route.styles.map((style) =>
    style.type === "inline"
      ? serializeHeadTag("style", {}, style.content)
      : serializeHeadTag("link", { rel: "stylesheet", href: assetUrl(style.src) }),
  );
  if (devStyles) {
    const modules = ["/@vite/client"];
    for (const { id, content, url } of devStyles) {
      head.push(serializeHeadTag("style", { "data-vite-dev-id": id }, content));
      modules.push(url);
    }
    for (const file of modules) {
      head.push(serializeHeadTag("script", { type: "module", src: assetUrl(file) }));
    }
  }
  for (const script of route.scripts) {
    if ("stage" in script) {
      if (script.stage === "head-inline")
        head.push(serializeHeadTag("script", {}, script.children));
    } else if (script.type === "external") {
      head.push(serializeHeadTag("script", { type: "module", src: assetUrl(script.value) }));
    } else {
      head.push(serializeHeadTag("script", { type: "module" }, script.value));
    }
  }
  return head;
}
