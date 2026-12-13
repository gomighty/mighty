# @gomighty/hono

Render Astro pages from Hono routes.

```ts
import { mighty } from "@gomighty/hono";
import { Hono } from "hono";

const app = new Hono().use(mighty());
app.get("/", (c) => c.render({ component: "index", partial: false }));

export default app;
```

Place the page at `astro/src/pages/index.astro`. Run Hono with `NODE_ENV=development` for development assets. For production, run `pnpm exec mighty-hono build` and serve `astro/dist/client` as static files.

See the [Hono guide](https://go-mighty.vercel.app/guides/backend-adapters/hono/) for mode overrides, props, and shared context.
