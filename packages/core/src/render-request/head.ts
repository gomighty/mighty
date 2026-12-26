import type { RouteInfo } from "astro";
import type { DefaultTreeAdapterTypes } from "parse5";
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

export function renderDocument(result: MightyPartialResult): string {
  const document = parse(result.content);
  const root = document.childNodes.find((node) => "tagName" in node);
  const head = root?.childNodes.find((node) => "tagName" in node);
  if (head?.tagName !== "head") throw new Error("Missing document head");

  const assets = getHeadFragment(result);
  // appendChild would reparent cached nodes and retain the request document.
  for (const asset of assets.childNodes) head.childNodes.push(asset);
  const hasDoctype = document.childNodes.some((node) => node.nodeName === "#documentType");
  return (hasDoctype ? "" : "<!DOCTYPE html>") + serialize(document);
}

export function collectHead(
  route: Pick<RouteInfo, "styles" | "scripts">,
  assetUrl: (file: string) => string,
  devStyles?: Iterable<DevStyle>,
): readonly string[] {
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
  return devStyles === undefined ? prepareHead(head) : head;
}

// Only production registers its private tag arrays. The instance owns their
// lifetime, and a null entry defers parsing until the first full render.
const fragments = new WeakMap<readonly string[], DefaultTreeAdapterTypes.DocumentFragment | null>();

export function prepareHead(tags: string[]): readonly string[] {
  fragments.set(tags, null);
  return Object.freeze(tags);
}

function getHeadFragment(result: MightyPartialResult): DefaultTreeAdapterTypes.DocumentFragment {
  const cached = fragments.get(result.head);
  if (cached) return cached;

  const fragment = parseFragment(renderHead(result));
  if (cached === undefined) return fragment;

  // parse5 builds text one character at a time. Compact inline CSS and JS before
  // retaining them so the cache doesn't keep a chain of strings per character.
  for (const asset of fragment.childNodes) {
    if (!("tagName" in asset)) continue;
    for (const child of asset.childNodes) {
      if (defaultTreeAdapter.isTextNode(child)) child.value = structuredClone(child.value);
    }
  }
  fragments.set(result.head, fragment);
  return fragment;
}
