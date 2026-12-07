import { defineConfig } from "vite-plus";

export default defineConfig({
  run: {
    tasks: {
      check: {
        command: ["vp check", "tsrs -b tsconfig.astro.json --noEmit --runExternalCode"],
        dependsOn: ["@gomighty/core#build", "@gomighty/hono#build", "@gomighty/docs#sync"],
      },
      test: {
        command: "vp test",
        dependsOn: ["@gomighty/core#build", "@gomighty/hono#build"],
      },
    },
  },
  fmt: {
    astro: true,
    sortImports: true,
    ignorePatterns: ["packages/core/fixtures/dev/basic/src/pages/error.astro"],
  },
  lint: {
    categories: {
      correctness: "error",
      suspicious: "error",
      perf: "error",
      nursery: "error",
    },
    plugins: [
      "typescript",
      "unicorn",
      "oxc",
      "vitest",
      "import",
      "promise",
      "node",
      "react",
      "jsx-a11y",
      "react-perf",
    ],
    env: { node: true },
    ignorePatterns: ["packages/core/fixtures/dev/basic/src/pages/error.astro", "eslint.config.mjs"],
    options: { typeAware: true, typeCheck: true, denyWarnings: true },
    rules: {
      "react/react-in-jsx-scope": "off",
      "import/no-unassigned-import": ["error", { allow: ["@tests/custom-matchers"] }],
      "typescript/consistent-type-imports": "error",
      "typescript/no-deprecated": "error",
      "typescript/no-unsafe-type-assertion": "error",
    },
    overrides: [
      {
        files: ["**/*.astro"],
        env: { browser: true },
        globals: { Astro: "readonly" },
      },
      {
        files: ["packages/core/src/context/index.ts", "packages/hono/src/shared.ts"],
        rules: { "typescript/no-unnecessary-type-parameters": "off" },
      },
      {
        files: ["packages/core/src/utils/astroDefaults.ts"],
        rules: { "typescript/no-unsafe-class-instance-assignment": "off" },
      },
      {
        files: ["packages/*/src/**"],
        rules: {
          "no-restricted-imports": [
            "error",
            {
              paths: [
                {
                  name: "vite",
                  allowTypeImports: true,
                  message:
                    "Astro can load a different copy of Vite than Mighty, so use Vite's types only and reach Vite through the server Astro creates.",
                },
              ],
            },
          ],
        },
      },
    ],
  },
  test: {
    projects: [
      "packages/!(core)",
      {
        extends: "./packages/core/vite.config.ts",
        root: "./packages/core",
        test: {
          name: "@gomighty/core",
          exclude: ["tests/dev/**"],
        },
      },
      {
        // Dev tests start real Astro dev servers on shared
        // fixtures, so their files run one at a time.
        extends: "./packages/core/vite.config.ts",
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
