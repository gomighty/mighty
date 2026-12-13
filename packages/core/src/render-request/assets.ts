import path from "node:path";
import { fileURLToPath } from "node:url";

import type { RouteInfo, SSRManifest } from "astro";
import type { RunnableDevEnvironment } from "vite";

import { serializeHeadTag } from "./head";

export type DevAssets = { env: RunnableDevEnvironment; assetBase: string };

export async function pageAssets(
  manifest: SSRManifest,
  route: RouteInfo,
  dev?: DevAssets,
): Promise<{ resolve: (id: string) => Promise<string>; head: string[] }> {
  function assetUrl(file: string) {
    if (!file || file.startsWith("data:")) return file;
    let prefix = dev?.assetBase ?? manifest.assetsPrefix;
    if (typeof prefix === "object") {
      const ext = path.posix.extname(new URL(file, "https://astro.build").pathname).slice(1);
      prefix = prefix[ext] || prefix.fallback;
    }
    return `${(prefix || manifest.base).replace(/\/$/, "")}/${file.replace(/^\//, "")}`;
  }

  async function resolve(id: string) {
    const file = dev
      ? await resolveDevModule(dev.env, manifest.rootDir, id)
      : manifest.entryModules[id];
    if (file === undefined) throw new Error(`Unable to resolve [${id}]`);
    return assetUrl(file);
  }

  const head = route.styles.map((style) =>
    style.type === "inline"
      ? serializeHeadTag("style", {}, style.content)
      : serializeHeadTag("link", { rel: "stylesheet", href: assetUrl(style.src) }),
  );
  if (dev) {
    head.push(...(await loadDevStyles(dev.env, route.routeData.component)));
    head.push(serializeHeadTag("script", { type: "module", src: assetUrl("/@vite/client") }));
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
  return { resolve, head };
}

async function loadDevStyles(env: RunnableDevEnvironment, component: string) {
  const id = `virtual:astro:dev-css:${component.replace(/\.astro$/, "@_@astro")}`;
  // Editing a newly added page can leave Astro’s virtual CSS module serving the old styles.
  const cached = env.moduleGraph.getModuleById("\0" + id);
  if (cached) env.moduleGraph.invalidateModule(cached);
  const { css } = await env.runner.import<{ css: Set<{ id: string; content: string }> }>(id);
  return Array.from(css, (style) =>
    serializeHeadTag("style", { type: "text/css", "data-vite-dev-id": style.id }, style.content),
  );
}

async function resolveDevModule(env: RunnableDevEnvironment, root: URL, id: string) {
  let resolved = await env.pluginContainer.resolveId(id);
  if (!resolved && id.endsWith(".jsx")) {
    resolved = await env.pluginContainer.resolveId(id.slice(0, -4));
  }
  const file = resolved?.id ?? id;
  if (!resolved || !path.isAbsolute(file)) return `/@id/${file}`;
  const rootPath = fileURLToPath(root).replaceAll(path.sep, "/");
  if (file.startsWith(rootPath)) return file.slice(rootPath.length);
  return `/@fs/${file.replace(/^\//, "")}`;
}
