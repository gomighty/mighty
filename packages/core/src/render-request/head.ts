import type { RouteInfo } from "astro";
import type { DefaultTreeAdapterTypes } from "parse5";
import { defaultTreeAdapter, html, parse, parseFragment, serialize, serializeOuter } from "parse5";
import type { DevStyle } from "virtual:astro:dev-css-all";
import type { RunnableDevEnvironment } from "vite";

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

// Only private tag arrays are registered. A null entry defers parsing until
// the first full render, and dropping the array releases its fragment.
const fragments = new WeakMap<readonly string[], DefaultTreeAdapterTypes.DocumentFragment | null>();

export function prepareHead(tags: readonly string[]): readonly string[] {
  fragments.set(tags, null);
  return Object.freeze(tags);
}

// Bound retained copies of shared CSS even when every route has its own scripts.
const maxDevHeads = 4;
const devHeads = new WeakMap<RunnableDevEnvironment, (readonly string[])[]>();

export function prepareDevHead(
  env: RunnableDevEnvironment,
  tags: readonly string[],
): readonly string[] {
  let recent = devHeads.get(env);
  if (!recent) {
    recent = [];
    devHeads.set(env, recent);
  }
  // Check page-specific scripts before large shared styles. HMR can change any tag.
  const index = recent.findIndex((head) => {
    if (head.length !== tags.length) return false;
    for (let i = tags.length - 1; i >= 0; i--) {
      if (head[i] !== tags[i]) return false;
    }
    return true;
  });
  const head = recent[index] ?? prepareHead(tags);
  if (index === 0) return head;

  if (index > 0) recent.splice(index, 1);
  recent.unshift(head);
  if (recent.length > maxDevHeads) recent.pop();
  return head;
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
