import { mighty, MightyConnectionError } from "@gomighty/hono";
import { Hono } from "hono";
import { secureHeaders } from "hono/secure-headers";

declare module "@gomighty/hono" {
  interface SharedContext {
    user?: string;
  }
}

interface Props {
  title?: string;
  src?: string;
}

const app = new Hono().use(secureHeaders()).use(mighty());
app.get("/health", (c) => c.text("OK"));
app.get("/src/*", (c) => c.text("backend"));
app.get("/show/:page", (c) => {
  c.var.share({ user: c.req.query("user") ?? "guest" });
  const component = c.req.param("page");
  const props: Props = component === "hello" ? { title: c.req.query("title") ?? "Hello" } : {};
  if (component === "remote") props.src = c.req.query("src");
  return c.render({
    component,
    props,
    partial: c.req.query("partial") === "1",
  });
});
app.all("*", (c) => c.text("backend", 404));
app.onError((error, c) => {
  if (error instanceof MightyConnectionError) return c.text(error.message, 503);
  return c.text(error.stack ?? error.message, 500);
});
export default app;
