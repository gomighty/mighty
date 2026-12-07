import { runInContext } from "@gomighty/core/context";
import type { SSRLoadedRenderer } from "astro";
import { experimental_AstroContainer as AstroContainer } from "astro/container";
import type { AstroComponentFactory } from "astro/runtime/server/index.js";

import type { MightyContext } from "@/types";

export async function render({
  componentPath,
  props,
  context,
  partial,
  renderers,
  resolve,
}: {
  componentPath: `${string}.astro`;
  props: Record<string, unknown>;
  context: MightyContext;
  partial: boolean;
  renderers: SSRLoadedRenderer[];
  resolve: (s: string) => Promise<string>;
}): Promise<string> {
  const container = await AstroContainer.create({
    renderers,
    resolve,
  });
  const component: AstroComponentFactory = (await import(/* @vite-ignore */ componentPath)).default;

  return runInContext(context, () => container.renderToString(component, { props, partial }));
}

export type MightyRenderFunction = typeof render;
