import type { RouteInfo } from "astro";
import type { devCSSMap } from "virtual:astro:dev-css-all";

import { collectHead } from "#/render-request/assets";

export async function collectDevHead(
  route: RouteInfo,
  assetUrl: (file: string) => string,
  cssMap: typeof devCSSMap,
): Promise<string[]> {
  const styles = await cssMap.get(route.routeData.component)?.();
  const css = Array.from(styles?.css ?? []);
  return collectHead(route, assetUrl, {
    styles: css.map(({ id, content }) => ({
      attributes: { "data-vite-dev-id": id },
      content,
    })),
    modules: ["/@vite/client", ...css.map(({ url }) => url)],
  });
}
