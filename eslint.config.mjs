// ESLint covers only `.astro` files: oxlint can't run type-aware rules on them yet.
import * as astroParser from "astro-eslint-parser";
import astro from "eslint-plugin-astro";
import { defineConfig } from "eslint/config";
import tseslint from "typescript-eslint";

export default defineConfig(
  {
    ignores: [
      "**/dist/**",
      "**/.astro/**",
      "packages/core/fixtures/dev/basic/src/pages/error.astro",
    ],
  },
  ...astro.configs["flat/recommended"],
  {
    files: ["**/*.astro"],
    extends: [tseslint.configs.recommendedTypeChecked],
    languageOptions: {
      // `recommendedTypeChecked` sets the typescript-eslint parser; restore the Astro one.
      parser: astroParser,
      parserOptions: {
        parser: tseslint.parser,
        // astro-eslint-parser doesn't support `projectService`.
        project: true,
        extraFileExtensions: [".astro"],
        tsconfigRootDir: import.meta.dirname,
      },
    },
    rules: {
      // Template JSX has no type (astro-eslint-parser declares no `JSX` namespace),
      // so every element returned from a `.map()` callback is reported.
      "@typescript-eslint/no-unsafe-return": "off",
    },
  },
);
