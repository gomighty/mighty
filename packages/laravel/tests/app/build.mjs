import path from "node:path";

import { build } from "astro";

await build({ root: "resources/astro", outDir: path.resolve("bootstrap/mighty") });
