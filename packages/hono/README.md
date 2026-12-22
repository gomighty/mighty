# @gomighty/hono

Serve Astro pages from Hono on Node.js or Cloudflare Workers. From the [Mighty checkout](../../README.md), run `pnpm mighty new ../my-app --adapter hono`. Add `--workers` to use Cloudflare.

```ts
import { mighty } from "@gomighty/hono";
import { Hono } from "hono";

const app = new Hono().use(mighty());

app.get("/", (c) => c.render({ component: "index", props: { name: "Ada" } }));

export default app;
```

Read the [Hono guide](../docs/src/content/docs/guides/backend-adapters/hono.mdx) for shared context, partials and existing projects.
