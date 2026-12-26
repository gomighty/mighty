import { defineConfig } from "vite-plus";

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
        files: [
          "packages/core/src/context.ts",
          "packages/core/src/shared-context.ts",
          "packages/core/src/astro.ts",
        ],
        rules: {
          "no-restricted-imports": [
            "error",
            { patterns: ["@gomighty/core", "#/index", "./index", "vite", "vite/**"] },
          ],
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
