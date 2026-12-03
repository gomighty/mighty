import path from "node:path";

import { defineConfig } from "vite-plus";

export default defineConfig({
  test: {
    include: ["tests/**/*.test.ts"],
    alias: {
      "@/": `${path.resolve(import.meta.dirname, "src")}/`,
    },
    testTimeout: 30000,
    // Test files share fixtures and clean them on setup, so run them one at a time.
    fileParallelism: false,
  },
});
