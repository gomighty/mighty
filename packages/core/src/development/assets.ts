import type { IncomingMessage, ServerResponse } from "node:http";
import { finished, type Readable } from "node:stream";

import { toFetchResponse, toReqRes } from "fetch-to-node";
import type { Connect } from "vite";

export async function serveViteAsset(
  middleware: (req: IncomingMessage, res: ServerResponse, next: Connect.NextFunction) => void,
  request: Request,
): Promise<Response | undefined> {
  if (request.method !== "GET") return undefined;
  const { signal } = request;
  signal.throwIfAborted();

  const { req, res } = toReqRes(request);
  return new Promise<Response>((resolve, reject) => {
    const abort = () => res.destroy(signal.reason);
    const cleanup = () => signal.removeEventListener("abort", abort);
    signal.addEventListener("abort", abort, { once: true });
    res.once("finish", cleanup);

    // fetch-to-node has no socket to notify middleware or stop its streams.
    const destroy = res.destroy.bind(res);
    res.destroy = (error = new Error("Asset response closed")) => {
      if (res.destroyed) return res;
      destroy(error);
      cleanup();
      req.destroy();
      res.emit("close");
      reject(error);
      return res;
    };
    res.on("error", (error) => res.destroy(error));

    // Closing a pipe destination only unpipes the file. Stop the read itself,
    // including when Vite opens it after the request has already aborted.
    res.on("pipe", (source: Readable) => {
      finished(source, { writable: false }, (error) => {
        if (error) res.destroy(error);
      });
      if (res.destroyed) source.destroy();
      else res.once("close", () => source.destroy());
    });

    function fail(error: unknown) {
      reject(error);
      res.destroy(error instanceof Error ? error : undefined);
    }

    void streamResponse(res).then(resolve, fail);
    try {
      middleware(req, res, (error: unknown) => {
        // Vite logs transform errors and calls next() without the error in middleware mode.
        if (error) return fail(error);
        cleanup();
        resolve(new Response(null, { status: 500 }));
      });
    } catch (error) {
      fail(error);
    }
  });
}

// fetch-to-node retains every write. Keep its headers and single end(data)
// handling, but use the Fetch body's byte budget for streamed writes.
async function streamResponse(res: ServerResponse) {
  let stream: ReadableStream<Uint8Array> | undefined;
  let controller: ReadableStreamDefaultController<Uint8Array>;
  let paused = false;
  const flush = res.flushHeaders.bind(res);
  const end = res.end.bind(res);

  res.flushHeaders = () => {
    if (stream || res.destroyed || res.writableEnded) return;
    flush();
    stream = new ReadableStream<Uint8Array>(
      {
        start(sink) {
          controller = sink;
          res.once("close", () => sink.error(res.errored));
        },
        pull() {
          if (paused) {
            paused = false;
            res.emit("drain");
          }
        },
        cancel() {
          res.destroy();
        },
      },
      new ByteLengthQueuingStrategy({ highWaterMark: res.writableHighWaterMark }),
    );
  };

  type WriteCallback = (error?: Error | null) => void;
  res.write = (
    chunk: string | Uint8Array,
    encoding?: BufferEncoding | WriteCallback,
    callback?: WriteCallback,
  ) => {
    if (res.destroyed || res.writableEnded) return false;
    res.flushHeaders();
    const bytes =
      typeof chunk === "string"
        ? Buffer.from(chunk, typeof encoding === "string" ? encoding : undefined)
        : Buffer.from(chunk);
    if (bytes.byteLength) controller.enqueue(bytes);
    const done = typeof encoding === "function" ? encoding : callback;
    if (done) queueMicrotask(done);
    paused = (controller.desiredSize ?? 0) <= 0;
    return !paused;
  };
  res.end = (
    chunk?: string | Uint8Array | (() => void),
    encoding?: BufferEncoding | (() => void),
    callback?: () => void,
  ) => {
    if (res.destroyed || res.writableEnded) return res;
    const data = typeof chunk === "function" ? undefined : chunk;
    const charset = typeof encoding === "string" ? encoding : "utf8";
    const done =
      typeof chunk === "function" ? chunk : typeof encoding === "function" ? encoding : callback;
    if (!stream) return end(data, charset, done);
    if (data != null) res.write(data, charset);
    controller.close();
    return end(done);
  };

  const response = await toFetchResponse(res);
  return stream && response.body ? new Response(stream, response) : response;
}
