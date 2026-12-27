import type { RouteInfo, SSRResult } from "astro";
import { type AstroComponentFactory, createComponent } from "astro/runtime/server/index.js";
import { escape as escapeHTML } from "html-escaper";
import type { DevStyle } from "virtual:astro:dev-css-all";

import type { MightyHead, MightyHeadElement } from "#/types";

export function withHead(
  page: AstroComponentFactory,
  { styles, scripts }: MightyHead,
): AstroComponentFactory {
  if (!styles.length && !scripts.length) return page;
  return createComponent(
    (result: SSRResult, props, slots) => {
      for (const style of styles) result.styles.add(style);
      for (const script of scripts) {
        const { src } = script.props;
        result.scripts.add(
          src ? { ...script, props: { ...script.props, src: escapeHTML(src) } } : script,
        );
      }
      return page(result, props, slots);
    },
    page.moduleId,
    page.propagation,
  );
}

export function collectHead(
  route: Pick<RouteInfo, "styles" | "scripts">,
  assetUrl: (file: string) => string,
  devStyles?: Iterable<DevStyle>,
): MightyHead {
  const styles = route.styles.map((style): MightyHeadElement =>
    style.type === "inline"
      ? { props: {}, children: style.content }
      : { props: { rel: "stylesheet", href: assetUrl(style.src) }, children: "" },
  );
  const scripts: MightyHeadElement[] = [];

  if (devStyles) {
    scripts.push({ props: { type: "module", src: assetUrl("/@vite/client") }, children: "" });
    for (const { id, content, url } of devStyles) {
      styles.push({ props: { "data-vite-dev-id": id }, children: content });
      scripts.push({ props: { type: "module", src: assetUrl(url) }, children: "" });
    }
  }
  for (const script of route.scripts) {
    if ("stage" in script) {
      if (script.stage === "head-inline") scripts.push({ props: {}, children: script.children });
    } else if (script.type === "external") {
      scripts.push({ props: { type: "module", src: assetUrl(script.value) }, children: "" });
    } else {
      scripts.push({ props: { type: "module" }, children: script.value });
    }
  }
  return { styles, scripts };
}
