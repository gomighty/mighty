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
      parser: astroParser,
      parserOptions: {
        parser: tseslint.parser,
        project: true,
        extraFileExtensions: [".astro"],
        tsconfigRootDir: import.meta.dirname,
      },
    },
  },
);
