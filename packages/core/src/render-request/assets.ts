import type { RouteInfo } from "astro";

import { serializeHeadTag } from "./head";

type AdditionalHead = {
  styles?: { attributes: Record<string, string>; content: string }[];
  modules?: string[];
};

export function collectHead(
  route: Pick<RouteInfo, "styles" | "scripts">,
  assetUrl: (file: string) => string,
  additional?: AdditionalHead,
): string[] {
  const moduleScript = (file: string) =>
    serializeHeadTag("script", { type: "module", src: assetUrl(file) });
  const head = route.styles.map((style) =>
    style.type === "inline"
      ? serializeHeadTag("style", {}, style.content)
      : serializeHeadTag("link", { rel: "stylesheet", href: assetUrl(style.src) }),
  );
  for (const style of additional?.styles ?? []) {
    head.push(serializeHeadTag("style", style.attributes, style.content));
  }
  for (const file of additional?.modules ?? []) head.push(moduleScript(file));
  for (const script of route.scripts) {
    if ("stage" in script) {
      if (script.stage === "head-inline")
        head.push(serializeHeadTag("script", {}, script.children));
    } else if (script.type === "external") {
      head.push(moduleScript(script.value));
    } else {
      head.push(serializeHeadTag("script", { type: "module" }, script.value));
    }
  }
  return head;
}
