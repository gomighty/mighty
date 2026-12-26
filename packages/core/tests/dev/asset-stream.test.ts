import { getEventListeners, once } from "node:events";
import type { ReadStream } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import { PassThrough } from "node:stream";

import { getFixture } from "@tests/fixture";
import { afterAll, assert, beforeAll, describe, expect, it, vi } from "vite-plus/test";

import { serveViteAsset } from "#/development/assets";

describe("Vite file streaming", () => {
  const fixture = getFixture("dev/basic");
  const file = fixture.outDir + "/asset.png";
  const url = "http://localhost/@fs" + file;
  const data = Buffer.alloc(2 * 1024 * 1024, 42);
  let server: Awaited<ReturnType<typeof fixture.startDevServer>>;
  let source: ReadStream;

  beforeAll(async () => {
    await mkdir(fixture.outDir, { recursive: true });
    await writeFile(file, data);
    server = await fixture.startDevServer({
      config: {
        vite: {
          plugins: [
            {
              name: "observe-asset-read",
              configureServer(vite) {
                vite.middlewares.use((_req, res, next) => {
                  res.once("pipe", (stream: ReadStream) => {
                    source = stream;
                  });
                  next();
                });
              },
            },
          ],
        },
      },
    });
  });

  afterAll(fixture.clean);

  it("pauses the file while the reader is idle and resumes without losing bytes", async () => {
    const response = await server.handleAssetRequest(new Request(url));
    assert(response?.body);
    expect(response.status).toBe(200);
    expect(response.headers.get("content-length")).toBe(String(data.length));
    expect(response.headers.get("content-type")).toBe("image/png");
    const reader = response.body.getReader();
    const first = await reader.read();
    assert(first.value);
    await vi.waitFor(() => {
      expect(source.isPaused()).toBe(true);
      expect(source.readableLength).toBeGreaterThan(0);
    });
    expect(source.bytesRead).toBeLessThan(data.length / 2);
    reader.releaseLock();
    const rest = await Array.fromAsync(response.body);
    expect(Buffer.concat([first.value, ...rest]).equals(data)).toBe(true);
  });

  async function startReading(signal?: AbortSignal) {
    const response = await server.handleAssetRequest(new Request(url, { signal }));
    assert(response?.body);
    const reader = response.body.getReader();
    assert(!(await reader.read()).done);
    return { reader, closed: once(source, "close") };
  }

  it("rejects further reads and closes the file on abort", async () => {
    const controller = new AbortController();
    const { reader, closed } = await startReading(controller.signal);
    controller.abort();
    await expect(reader.read()).rejects.toBe(controller.signal.reason);
    await closed;
    expect(source.bytesRead).toBeLessThan(data.length);
  });

  it("closes the file on reader cancellation", async () => {
    const { reader, closed } = await startReading();
    await reader.cancel();
    expect((await reader.read()).done).toBe(true);
    await closed;
    expect(source.bytesRead).toBeLessThan(data.length);
  });

  it("preserves Vite's range headers and partial body", async () => {
    const response = await server.handleAssetRequest(
      new Request(url, { headers: { range: "bytes=10-19" } }),
    );
    assert(response);
    expect(response.status).toBe(206);
    expect(response.headers.get("content-range")).toBe(`bytes 10-19/${data.length}`);
    expect(response.headers.get("content-length")).toBe("10");
    expect(await response.text()).toBe("**********");
  });
});

const url = "http://localhost/__mighty__/asset";

it("skips middleware when the request is already aborted", async () => {
  const middleware = vi.fn<() => void>();
  const signal = AbortSignal.abort();
  await expect(serveViteAsset(middleware, new Request(url, { signal }))).rejects.toBe(
    signal.reason,
  );
  expect(middleware).not.toHaveBeenCalled();
});

it("stops files opened after a disconnect before headers", async () => {
  const controller = new AbortController();
  const source = new PassThrough();
  const pending = serveViteAsset(
    (_req, res) => {
      controller.abort();
      source.pipe(res);
    },
    new Request(url, { signal: controller.signal }),
  );
  await expect(pending).rejects.toBe(controller.signal.reason);
  expect(source.destroyed).toBe(true);
});

it("propagates file errors to a pending read", async () => {
  const source = new PassThrough();
  const response = await serveViteAsset((_req, res) => {
    source.pipe(res);
    source.write("first");
  }, new Request(url));
  assert(response?.body);
  const reader = response.body.getReader();
  expect((await reader.read()).done).toBe(false);
  const error = new Error("read failed");
  const pending = reader.read();
  source.destroy(error);
  await expect(pending).rejects.toBe(error);
});

it("preserves a single end(data) response, its headers and callback", async () => {
  const request = new Request(url);
  const done = vi.fn<() => void>();
  const response = await serveViteAsset((_req, res) => {
    res.setHeader("Content-Type", "text/javascript");
    res.setHeader("ETag", '"v1"');
    res.end("✓", done);
  }, request);
  assert(response);
  expect(response.headers.get("content-type")).toBe("text/javascript");
  expect(response.headers.get("content-length")).toBe("3");
  expect(response.headers.get("etag")).toBe('"v1"');
  expect(await response.text()).toBe("✓");
  expect(done).toHaveBeenCalledOnce();
  expect(getEventListeners(request.signal, "abort")).toHaveLength(0);
});

it.each([204, 304])("keeps %i responses bodyless", async (status) => {
  const response = await serveViteAsset((_req, res) => {
    res.writeHead(status, { ETag: '"v1"' });
    res.write("ignored");
    res.end();
  }, new Request(url));
  expect(response?.status).toBe(status);
  expect(response?.headers.get("etag")).toBe('"v1"');
  expect(response?.body).toBeNull();
});

it("completes writes in order before the end callback and finish", async () => {
  const events: string[] = [];
  const finished = Promise.withResolvers<void>();
  const response = await serveViteAsset((_req, res) => {
    res.once("finish", () => {
      events.push("finish");
      finished.resolve();
    });
    res.writeHead(201, "Created", { "set-cookie": ["a=1", "b=2"] });
    res.flushHeaders();
    res.write("ab", () => events.push("first"));
    res.write("63", "hex", () => events.push("second"));
    res.end("64", "hex", () => events.push("end"));
    assert(res.writableEnded);
  }, new Request(url));
  assert(response);
  expect(response.status).toBe(201);
  expect(response.statusText).toBe("Created");
  expect(response.headers.getSetCookie()).toEqual(["a=1", "b=2"]);
  expect(await response.text()).toBe("abcd");
  await finished.promise;
  expect(events.slice(0, 2)).toEqual(["first", "second"]);
  expect(events.slice(2).toSorted()).toEqual(["end", "finish"]);
});

it("discards queued bytes on abort even after the producer calls end", async () => {
  const controller = new AbortController();
  const response = await serveViteAsset(
    (_req, res) => {
      res.write("first");
      res.end("last");
    },
    new Request(url, { signal: controller.signal }),
  );
  assert(response?.body);
  const reader = response.body.getReader();
  expect((await reader.read()).done).toBe(false);
  controller.abort();
  await expect(reader.read()).rejects.toBe(controller.signal.reason);
});

it.each(["abort", "cancel"])(
  "settles queued callbacks on %s without another read",
  async (mode) => {
    const close = vi.fn<() => void>();
    const controller = new AbortController();
    const request = new Request(url, { signal: controller.signal });
    const errors: (Error | null | undefined)[] = [];
    const record = (error?: Error | null) => errors.push(error);
    const response = await serveViteAsset((_req, res) => {
      res.once("close", close);
      res.write(Buffer.alloc(res.writableHighWaterMark), record);
      res.write("queued", record);
      res.end(record);
    }, request);
    assert(response?.body);
    const reason = new Error("disconnected");
    if (mode === "abort") controller.abort(reason);
    else await response.body.cancel(reason);
    await vi.waitFor(() => expect(errors).toHaveLength(3));
    expect(errors).toEqual([reason, reason, reason]);
    expect(close).toHaveBeenCalledOnce();
    expect(getEventListeners(request.signal, "abort")).toHaveLength(0);
  },
);

it("reports only undelivered writes as errors when cancellation has no reason", async () => {
  const errors: (Error | null | undefined)[] = [];
  const record = (error?: Error | null) => errors.push(error);
  const response = await serveViteAsset((_req, res) => {
    res.flushHeaders();
    res.write("first", record);
    res.write("pending", record);
    res.end(record);
  }, new Request(url));
  assert(response?.body);
  const reader = response.body.getReader();
  expect((await reader.read()).done).toBe(false);
  await reader.cancel();
  expect((await reader.read()).done).toBe(true);
  await vi.waitFor(() => expect(errors).toHaveLength(3));
  expect(errors[0]).toBeFalsy();
  expect(errors[1]).toBeInstanceOf(Error);
  expect(errors[2]).toBeInstanceOf(Error);
});

it("rejects on a premature file close before headers", async () => {
  const source = new PassThrough();
  const pending = serveViteAsset((_req, res) => {
    source.pipe(res);
    source.destroy();
  }, new Request(url));
  await expect(pending).rejects.toMatchObject({ code: "ERR_STREAM_PREMATURE_CLOSE" });
});

it("propagates middleware errors before headers", async () => {
  const error = new Error("middleware failed");
  const pending = serveViteAsset((_req, _res, next) => next(error), new Request(url));
  await expect(pending).rejects.toBe(error);
});

it("fulfills overlapping reads after headers flush", async () => {
  const source = new PassThrough();
  const response = await serveViteAsset((_req, res) => {
    res.flushHeaders();
    source.pipe(res);
  }, new Request(url));
  assert(response?.body);
  const reader = response.body.getReader();
  const pending = Promise.all([reader.read(), reader.read(), reader.read()]);
  source.write("a");
  source.end("b");
  const [first, second, last] = await pending;
  expect(first.value?.[0]).toBe(97);
  expect(second.value?.[0]).toBe(98);
  expect(last.done).toBe(true);
});
