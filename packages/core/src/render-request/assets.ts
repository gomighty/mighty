import type { RouteInfo } from "astro";

import { serializeHeadTag } from "./head";

export type PageAssets = {
  resolve: (id: string) => Promise<string>;
  head: string[];
};

type AdditionalHead = {
  styles?: { attributes: Record<string, string>; content: string }[];
  modules?: string[];
};

export function collectHead(
  route: Pick<RouteInfo, "styles" | "scripts">,
  assetUrl: (file: string) => string,
  additional?: AdditionalHead,
): string[] {
  const head = route.styles.map((style) =>
    style.type === "inline"
      ? serializeHeadTag("style", {}, style.content)
      : serializeHeadTag("link", { rel: "stylesheet", href: assetUrl(style.src) }),
  );
  additional?.styles?.forEach((style) => {
    head.push(serializeHeadTag("style", style.attributes, style.content));
  });
  additional?.modules?.forEach((file) => {
    head.push(serializeHeadTag("script", { type: "module", src: assetUrl(file) }));
  });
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
