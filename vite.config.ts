import { defineConfig } from "vite-plus";
import type { OxlintConfig } from "vite-plus/lint";

const nodeRuntime = ["**/node", "**/node/**", "@gomighty/core", "#/index", "../index", ".."];
const workerRuntime = ["**/cloudflare", "**/cloudflare/**", "cloudflare:*"];
const tooling = [
  "**/integration",
  "**/integration/**",
  "**/adapter",
  "**/adapter.ts",
  "fetch-to-node",
  "vite",
  "vite/**",
];

function onlyImports(...allowed: string[]): OxlintConfig["rules"] {
  const patterns = ["**", ...allowed.map((source) => `!${source}`)];
  return { "no-restricted-imports": ["error", { patterns }] };
}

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
      "react/react-in-jsx-scope": "off",
      "import/no-unassigned-import": ["error", { allow: ["@tests/custom-matchers"] }],
      "typescript/consistent-type-imports": "error",
      "typescript/no-deprecated": "error",
      "typescript/no-unsafe-type-assertion": "error",
    },
    overrides: [
      {
        files: ["packages/core/src/{asset-request,render-request,development,context}/**/*.ts"],
        rules: {
          "no-restricted-imports": [
            "error",
            { patterns: [...nodeRuntime, ...workerRuntime, ...tooling] },
          ],
        },
      },
      {
        files: ["packages/core/src/node/**/*.ts"],
        rules: {
          "no-restricted-imports": ["error", { patterns: workerRuntime }],
        },
      },
      {
        files: ["packages/core/src/cloudflare/**/*.ts"],
        rules: {
          "no-restricted-imports": ["error", { patterns: [...nodeRuntime, ...tooling] }],
        },
      },
      {
        files: [
          "packages/core/src/node/adapter.ts",
          "packages/core/src/cloudflare/integration/**/*.ts",
          "packages/core/src/integration.ts",
        ],
        rules: {
          "no-restricted-imports": [
            "error",
            { patterns: [...nodeRuntime, ...workerRuntime, "../*"] },
          ],
        },
      },
      {
        files: ["packages/core/src/cloudflare/client.ts"],
        rules: onlyImports(
          "cloudflare:workers",
          "./transport",
          "#/asset-request/handler",
          "#/errors",
          "#/types",
        ),
      },
      {
        files: ["packages/core/src/cloudflare/transport.ts"],
        rules: onlyImports("#/types"),
      },
      {
        files: ["packages/core/src/asset-request/handler.ts"],
        rules: onlyImports("./paths"),
      },
      {
        files: ["packages/core/src/asset-request/paths.ts", "packages/core/src/{types,errors}.ts"],
        rules: onlyImports(),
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
