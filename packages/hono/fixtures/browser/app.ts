import { createServer } from "node:http";

import { mighty } from "@gomighty/hono";
import { getRequestListener } from "@hono/node-server";
import { Hono } from "hono";

const app = new Hono();
const server = createServer(getRequestListener(app.fetch));
app.use(
  mighty({
    mode: "development",
    config: { root: import.meta.dirname, base: "/app/", vite: { server: { ws: { server } } } },
  }),
);
app.get("/show/:page", (c) =>
  c.render({ page: c.req.param("page"), partial: c.req.query("partial") === "1" }),
);
app.onError((error, c) => c.text(error.message, 500));
server.listen(0, "127.0.0.1", () => {
  const address = server.address();
  if (address && typeof address !== "string")
    console.log(`Ready on http://127.0.0.1:${address.port}`);
});
