import path from "node:path";

import * as astroParser from "astro-eslint-parser";
import astro from "eslint-plugin-astro";
import { defineConfig, globalIgnores, includeIgnoreFile } from "eslint/config";
import tseslint from "typescript-eslint";

export default defineConfig(
  includeIgnoreFile(path.join(import.meta.dirname, ".gitignore")),
  globalIgnores(["packages/core/fixtures/dev/basic/src/pages/error.astro"]),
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
