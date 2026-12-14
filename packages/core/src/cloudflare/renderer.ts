import { createApp } from "astro/app/entrypoint";
import { WorkerEntrypoint } from "cloudflare:workers";

import { createProductionRuntime } from "#/render-request/production";
import { render } from "#/render-request/renderer";
import type { MightyRenderRequest } from "#/types";

import type { Reply } from "./transport";

const runtime = createProductionRuntime(createApp().manifest);

export default class Renderer extends WorkerEntrypoint<{ ASSETS: Fetcher }> {
  async render(request: MightyRenderRequest): Promise<Reply> {
    try {
      return { result: await render(request, runtime) };
    } catch (error) {
      const { name, message, stack } = error instanceof Error ? error : new Error(String(error));
      return { error: { name, message, stack } };
    }
  }
}
