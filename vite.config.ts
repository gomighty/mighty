import { defineConfig } from "vite-plus";

const nodeRuntime = ["**/node", "**/node/**", "@gomighty/core", "#/index", "../index", ".."];
const workerRuntime = ["**/cloudflare", "**/cloudflare/**", "cloudflare:*"];
const tooling = [
  "**/integration",
  "**/integration.ts",
  "**/integration/**",
  "**/adapter",
  "**/adapter.ts",
  "fetch-to-node",
  "vite",
  "vite/**",
];
const assetPaths = {
  group: ["**/asset-request/paths", "**/asset-request/paths.ts"],
  allowImportNames: ["ASSET_MOUNT", "IMAGE_ROUTE", "getImageEndpoint"],
};

export default defineConfig({
  run: {
    tasks: {
      check: {
        command: ["vp check", "tsrs -b tsconfig.astro.json --noEmit --runExternalCode"],
        dependsOn: ["@gomighty/docs#sync"],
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
      "no-restricted-imports": ["error", { patterns: [assetPaths] }],
      "react/react-in-jsx-scope": "off",
      "import/no-unassigned-import": ["error", { allow: ["@tests/custom-matchers"] }],
      "typescript/consistent-type-imports": "error",
      "typescript/no-deprecated": "error",
      "typescript/no-unsafe-type-assertion": "error",
    },
    overrides: [
      {
        files: [
          "packages/core/src/pages.ts",
          "packages/core/src/{asset-request,render-request,development,context}/**/*.ts",
        ],
        rules: {
          "no-restricted-imports": [
            "error",
            { patterns: [...nodeRuntime, ...workerRuntime, ...tooling, assetPaths] },
          ],
        },
      },
      {
        files: ["packages/core/src/node/**/*.ts"],
        rules: {
          "no-restricted-imports": ["error", { patterns: [...workerRuntime, assetPaths] }],
        },
      },
      {
        files: ["packages/core/src/cloudflare/**/*.ts"],
        rules: {
          "no-restricted-imports": [
            "error",
            { patterns: [...nodeRuntime, ...tooling, assetPaths] },
          ],
        },
      },
      {
        files: [
          "packages/core/src/asset-request/integration.ts",
          "packages/core/src/node/adapter.ts",
          "packages/core/src/cloudflare/integration/**/*.ts",
          "packages/core/src/integration/**/*.ts",
        ],
        rules: {
          "no-restricted-imports": [
            "error",
            { patterns: [...nodeRuntime, ...workerRuntime, "../*", assetPaths] },
          ],
        },
      },
      {
        files: ["packages/core/src/cloudflare/client.ts"],
        rules: {
          "no-restricted-imports": [
            "error",
            {
              patterns: [
                "**",
                "!cloudflare:workers",
                "!mighty-build",
                "!#/asset-request/paths",
                "!#/render-request/resolveRenderRequest",
                "!./transport",
                "!#/errors",
                "!#/types",
                { group: ["#/asset-request/paths"], allowImportNames: ["getImageEndpoint"] },
              ],
            },
          ],
        },
      },
      {
        files: ["packages/core/src/cloudflare/transport.ts"],
        rules: {
          "no-restricted-imports": ["error", { patterns: ["**", "!#/types"] }],
        },
      },
      {
        files: ["packages/core/src/asset-request/handler.ts"],
        rules: {
          "no-restricted-imports": ["error", { patterns: ["**", "!./paths"] }],
        },
      },
      {
        files: ["packages/core/src/asset-request/paths.ts", "packages/core/src/{types,errors}.ts"],
        rules: {
          "no-restricted-imports": ["error", { patterns: ["**"] }],
        },
      },
      {
        files: ["**/*.astro"],
        env: { browser: true },
        globals: { Astro: "readonly" },
      },
    ],
  },
  test: {
    projects: ["packages/*"],
    env: { ASTRO_DISABLE_UPDATE_CHECK: "true" },
  },
});
