import type { RouteData, RouteInfo, SSRElement, SSRManifest, SSRResult } from "astro";
import { renderScriptElement } from "astro/runtime/server/index.js";
import type { RunnableDevEnvironment } from "vite";

import { serializeStylesheet } from "./head";

const astroDist = new URL("./dist/", import.meta.resolve("astro/package.json"));

type ManifestAssets = {
  resolve: (manifest: SSRManifest, id: string) => Promise<string>;
  headElements: (
    manifest: SSRManifest,
    route: RouteData,
  ) => Promise<Pick<SSRResult, "styles" | "scripts">>;
};

type Resolve = (id: string) => Promise<string>;
type DevStyle = { id: string; content: string };

export type DevAssets = { env: RunnableDevEnvironment; assetBase: string };

export async function pageAssets(
  manifest: SSRManifest,
  route: RouteInfo,
  dev?: DevAssets,
): Promise<{ resolve: Resolve; head: string[] }> {
  const { productionEnvironment: astro }: { productionEnvironment: ManifestAssets } = await import(
    new URL("core/environment/production.js", astroDist).href
  );
  const { styles, scripts } = await astro.headElements(
    { ...manifest, routes: [route], assetsPrefix: dev?.assetBase ?? manifest.assetsPrefix },
    route.routeData,
  );
  const head = Array.from(styles, serializeStylesheet);
  if (dev) {
    const css = await loadDevStyles(dev.env, route.routeData.component);
    head.push(...css.map(serializeStylesheet));
    head.push(
      renderScriptElement({
        props: { type: "module", src: dev.assetBase + "/@vite/client" },
        children: "",
      }),
    );
  }
  head.push(...Array.from(scripts, renderScriptElement));

  const resolve = dev
    ? await devResolver(dev, manifest.rootDir)
    : (id: string) => astro.resolve(manifest, id);
  return { resolve, head };
}

async function loadDevStyles(
  env: RunnableDevEnvironment,
  component: string,
): Promise<SSRElement[]> {
  const { getDevCSSModuleName }: { getDevCSSModuleName: (component: string) => string } =
    await import(new URL("vite-plugin-css/util.js", astroDist).href);
  const id = getDevCSSModuleName(component);
  // Editing a newly added page can leave Astro’s virtual CSS module serving the old styles.
  const cached = env.moduleGraph.getModuleById("\0" + id);
  if (cached) env.moduleGraph.invalidateModule(cached);
  const { css } = await env.runner.import<{ css: Set<DevStyle> }>(id);
  return Array.from(css, (style) => ({
    props: { type: "text/css", "data-vite-dev-id": style.id },
    children: style.content,
  }));
}

async function devResolver({ env, assetBase }: DevAssets, root: URL): Promise<Resolve> {
  const loader = {
    resolveId: async (id: string) => (await env.pluginContainer.resolveId(id))?.id,
  };
  type ResolveIdToUrl = (moduleLoader: typeof loader, id: string, root: URL) => Promise<string>;
  const { resolveIdToUrl }: { resolveIdToUrl: ResolveIdToUrl } = await import(
    new URL("core/viteUtils.js", astroDist).href
  );
  return async (id) => assetBase + (await resolveIdToUrl(loader, id, root));
}
