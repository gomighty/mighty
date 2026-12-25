import type { PlaywrightTestConfig } from "@playwright/test";

const server = {
  cwd: "./fixtures/cloudflare",
  gracefulShutdown: { signal: "SIGINT", timeout: 8000 },
  env: {
    CLOUDFLARE_DEV_REGISTRY_PATH: ".wrangler/dev-registry",
    WRANGLER_SEND_METRICS: "false",
    WRANGLER_HIDE_BANNER: "true",
    ASTRO_DEV_BACKGROUND: "0",
    ASTRO_DISABLE_UPDATE_CHECK: "true",
    ASTRO_TELEMETRY_DISABLED: "1",
  },
} as const;

const config: PlaywrightTestConfig = {
  testDir: "./e2e",
  webServer: [
    {
      ...server,
      command: "astro dev --root ./astro --port 0",
      wait: { stdout: /watching for file changes/ },
    },
    {
      ...server,
      command: "wrangler dev --config wrangler.dev.jsonc --local --port 0 --inspector-port 0",
      wait: { stdout: /Ready on (?<HONO_ORIGIN>http:\/\/[^:]+:\d+)/ },
    },
  ],
};

export default config;
