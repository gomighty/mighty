import { runInContext } from "@gomighty/core/context";
import type { SSRLoadedRenderer } from "astro";
import { experimental_AstroContainer as AstroContainer } from "astro/container";
import type { AstroComponentFactory } from "astro/runtime/server/index.js";

import type { MightyContext } from "@/types";

// Each Vite module runner loads its own instance of this module, so after a restart
// the new runner starts with no container and builds one.
let container: Promise<AstroContainer> | undefined;

export type ContainerSetup = () => Promise<{
  renderers: SSRLoadedRenderer[];
  resolve: (s: string) => Promise<string>;
}>;

export async function render({
  componentPath,
  props,
  context,
  partial,
  setup,
}: {
  componentPath: `${string}.astro`;
  props: Record<string, unknown>;
  context: MightyContext;
  partial: boolean;
  setup: ContainerSetup;
}): Promise<string> {
  container ??= setup().then((options) => AstroContainer.create(options));
  const created = await container;
  const component: AstroComponentFactory = (await import(/* @vite-ignore */ componentPath)).default;

  return runInContext(context, () => created.renderToString(component, { props, partial }));
}

export type MightyRenderFunction = typeof render;
