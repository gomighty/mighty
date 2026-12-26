import type { PlaywrightTestConfig } from "@playwright/test";

const config: PlaywrightTestConfig = {
  testDir: "./e2e",
  webServer: {
    command: "node fixtures/browser/app.ts",
    gracefulShutdown: { signal: "SIGINT", timeout: 8000 },
    env: {
      NODE_ENV: "development",
      ASTRO_DISABLE_UPDATE_CHECK: "true",
      ASTRO_TELEMETRY_DISABLED: "1",
    },
    wait: { stdout: /Ready on (?<HONO_ORIGIN>http:\/\/[^:]+:\d+)/ },
  },
};

export default config;
