import type { APIRoute } from "astro";

export const GET: APIRoute = ({ request, url, locals }) => {
  if (!("cfContext" in locals)) throw new Error("missing execution context");
  if (url.searchParams.has("fail")) throw new Error("image failed");
  return new Response(`${request.headers.get("x-test")} ${url.searchParams.get("key")}`, {
    status: 503,
  });
};
