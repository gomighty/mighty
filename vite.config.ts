import { defineConfig } from "vite-plus";

// oxlint can't type-check `.astro` files yet (voidzero-dev/vite-plus#3476, oxc-project/oxc#30135),
// so the `check` task runs the tsrs CLI with the Astro content mapper on each Astro project.
const checkAstro = ["packages/docs", "packages/core/fixtures", "packages/hono/fixtures"].map(
  (dir) => `tsrs -p ${dir}/tsconfig.astro.json --noEmit --runExternalCode`,
);

// Intentionally invalid: the dev error tests render it.
const invalidFixture = "packages/core/fixtures/dev/basic/src/pages/error.astro";

export default defineConfig({
  run: {
    tasks: {
      check: {
        command: ["vp check", ...checkAstro],
        dependsOn: ["@gomighty/core#build", "@gomighty/hono#build", "@gomighty/docs#sync"],
      },
    },
  },
  fmt: {
    astro: true,
    sortImports: true,
    ignorePatterns: [invalidFixture],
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
    ignorePatterns: [invalidFixture, "eslint.config.mjs"],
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
        // `getContext<T>()` and `shared<T>()` let callers name the shape of the context they shared.
        files: ["packages/core/src/context/index.ts", "packages/hono/src/shared.ts"],
        rules: { "typescript/no-unnecessary-type-parameters": "off" },
      },
      {
        // Astro exports `AstroIntegrationLogger` only as a type, so the silent logger is a plain object.
        files: ["packages/core/src/utils/astroDefaults.ts"],
        rules: { "typescript/no-unsafe-class-instance-assignment": "off" },
      },
    ],
  },
});
