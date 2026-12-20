import { defineMiddleware } from "astro:middleware";

export const onRequest = defineMiddleware(({ url }, next) => {
  if (url.pathname.includes("/_image")) return new Response("middleware", { status: 418 });
  return next();
});
