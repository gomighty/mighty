import { once } from "node:events";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import path from "node:path";

import { imageMetadata } from "astro/assets/utils";
import { assert, expect } from "vite-plus/test";

type ImageResponse = Pick<Response, "status" | "arrayBuffer" | "text"> & {
  headers: Pick<Headers, "get">;
  body: unknown;
};
type RequestImage = (
  url: string,
  init?: { method: string },
) => Promise<ImageResponse> | ImageResponse;

export async function expectImage(
  response: ImageResponse,
  format: string,
  width: number,
): Promise<void> {
  expect(response.status).toBe(200);
  expect(response.headers.get("content-type")).toBe("image/" + format);
  const metadata = await imageMetadata(new Uint8Array(await response.arrayBuffer()));
  expect(metadata).toMatchObject({
    format: format === "jpeg" ? "jpg" : format,
    width,
    height: width,
  });
}

export function imageSrc(html: string): string {
  const src = html.match(/<img [^>]*?src="([^"]+)"/)?.[1];
  assert(src);
  return src.replaceAll("&amp;", "&");
}

export async function checkVariants(
  request: RequestImage,
  page: string,
  endpoint: string,
): Promise<void> {
  const html = await (await request(page)).text();
  const src = imageSrc(html);
  expect(src.split("?")[0]).toBe(endpoint);
  const response = await request(src);
  await expectImage(response, "webp", 48);
  expect(response.headers.get("cache-control")).toContain("max-age=");
  const head = await request(src, { method: "HEAD" });
  expect(head.status).toBe(200);
  expect(head.headers.get("content-type")).toBe("image/webp");
  expect(head.body).toBeNull();

  const fragment = await (await request(page + "?partial=1")).text();
  const sources = fragment.match(/<source [^>]*?srcset="([^"]+)"/)?.[1];
  assert(sources);
  const urls = sources.replaceAll("&amp;", "&").split(", ");
  expect(urls).toHaveLength(2);
  await Promise.all(
    urls.map(async (variant, index) => {
      const [url, descriptor] = variant.split(" ");
      const width = index === 0 ? 32 : 64;
      assert(url);
      expect(descriptor).toBe(width + "w");
      await expectImage(await request(url), "jpeg", width);
    }),
  );
  const thumbnail = imageSrc(fragment.slice(fragment.indexOf("</picture>")));
  await expectImage(await request(thumbnail), "png", 24);
}

export async function checkRemote(request: RequestImage, page: string): Promise<void> {
  const png = await readFile(
    path.join(import.meta.dirname, "../fixtures/cloudflare/astro/src/assets/sample.png"),
  );
  const server = createServer((_req, res) => {
    res.writeHead(200, { "Content-Type": "image/png" });
    res.end(png);
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  try {
    const address = server.address();
    assert(address && typeof address !== "string");
    const src = `http://127.0.0.1:${address.port}/sample.png`;
    const remote = imageSrc(await (await request(page + "?src=" + encodeURIComponent(src))).text());
    await expectImage(await request(remote), "webp", 36);
    expect((await request(remote.replace("127.0.0.1", "localhost"))).status).toBe(403);
  } finally {
    server.close();
  }
}
