import { serve, type ServerType } from "@hono/node-server";

import { createApp, type SidecarOptions } from "./sidecar";

export type { SidecarOptions };

export function startSidecar(options: SidecarOptions): ServerType {
  const app = createApp(options);
  return serve({
    fetch: app.fetch,
    hostname: options.hostname ?? "127.0.0.1",
    port: options.port ?? 13715,
  });
}
