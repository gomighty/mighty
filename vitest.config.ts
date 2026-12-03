import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    projects: [
      "packages/!(core)",
      {
        extends: "./packages/core/vitest.config.ts",
        root: "./packages/core",
        test: {
          name: "@gomighty/core",
          exclude: ["tests/dev/**"],
        },
      },
      {
        // Dev tests start real Astro dev servers on shared
        // fixtures, so their files run one at a time.
        extends: "./packages/core/vitest.config.ts",
        root: "./packages/core",
        test: {
          name: "@gomighty/core (dev)",
          // `include` would be appended to the extended config's, so exclude instead.
          exclude: ["tests/!(dev)/**"],
          fileParallelism: false,
        },
      },
    ],
    testTimeout: 30000,
    env: { ASTRO_DISABLE_UPDATE_CHECK: "true" },
  },
});
