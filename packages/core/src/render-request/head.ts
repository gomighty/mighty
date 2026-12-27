import type { RouteInfo } from "astro";
import { escape as escapeHTML } from "html-escaper";
import { CommentNode, HTMLElement, type Node, parse, TextNode } from "node-html-parser";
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
  const element = new HTMLElement(tagName, {});
  for (const [name, value] of Object.entries(attributes)) {
    element.setAttribute(name, escapeHTML(value));
  }
  if (content) element.textContent = content;
  return element.toString();
}

const headTags = new Set(
  "base basefont bgsound link meta noframes noscript script style template title".split(" "),
);

function isWhitespaceOrComment(node?: Node): boolean {
  return (
    node instanceof CommentNode || (node instanceof TextNode && !/[^\t\n\f\r ]/.test(node.rawText))
  );
}

function ensureElement(parent: HTMLElement, name: "html" | "head" | "body", from = 0): HTMLElement {
  const nodes = parent.childNodes;
  while (isWhitespaceOrComment(nodes[from])) from++;
  const first = nodes[from];
  if (first instanceof HTMLElement && first.localName === name) return first;

  let end = nodes.length;
  if (name === "head") {
    end = from;
    while (
      isWhitespaceOrComment(nodes[end]) ||
      headTags.has(nodes[end]?.rawTagName.toLowerCase() ?? "")
    )
      end++;
  }

  const element = new HTMLElement(name, {}, "", parent);
  element.set_content(nodes.splice(from, end - from, element));
  return element;
}

export function renderDocument(result: MightyPartialResult): string {
  const source = result.content.replace(/^[\t\n\f\r ]*<!doctype\s+html\s*>/i, "");
  const document = parse(source, { comment: true, parseNoneClosedTags: true });
  const root = ensureElement(document, "html");
  const head = ensureElement(root, "head");
  ensureElement(root, "body", root.childNodes.indexOf(head) + 1);
  head.appendChild(new TextNode(renderHead(result)));
  return "<!DOCTYPE html>" + document.toString();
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
