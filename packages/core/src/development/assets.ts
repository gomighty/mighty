import type { IncomingMessage, ServerResponse } from "node:http";
import { finished, type Readable, Writable } from "node:stream";
import type { Transformer } from "node:stream/web";
import { callbackify } from "node:util";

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

// fetch-to-node retains every write. Only adapt streaming responses, leaving
// single end(data) calls (including Vite transforms) to fetch-to-node.
async function streamResponse(res: ServerResponse) {
  const write = res.write.bind(res);
  const end = res.end.bind(res);
  let body: ReturnType<typeof start> | undefined;

  function start() {
    let abort: () => void;
    const transformer: Transformer<Uint8Array, Uint8Array> = {
      start(controller) {
        // Destroying just the writer can leave a blocked write waiting for another read.
        abort = () => controller.error(res.errored);
        res.once("close", abort);
      },
      cancel() {
        // The reader is already cancelling. Don't error the stream a second time.
        res.off("close", abort);
        res.destroy();
      },
    };
    const { readable, writable } = new TransformStream(transformer);
    // A reasonless cancel rejects pending writes with undefined. callbackify
    // turns that rejection into an Error instead of a successful Node callback.
    const sink = writable.getWriter();
    const writeChunk = callbackify(sink.write.bind(sink));
    const writer = new Writable({
      write(chunk, _encoding, done) {
        writeChunk(chunk, done);
      },
      final: callbackify(sink.close.bind(sink)),
    });
    writer.on("drain", () => res.emit("drain"));
    writer.on("error", (error) => res.destroy(error));
    writer.once("finish", () => {
      if (!res.destroyed) end();
    });
    // end() marks the writer ended immediately. The response finishes after it drains.
    Object.defineProperty(res, "writableEnded", {
      configurable: true,
      get: () => writer.writableEnded,
    });
    return { write: writer.write.bind(writer), end: writer.end.bind(writer), readable };
  }

  type WriteCallback = (error?: Error | null) => void;
  res.write = (chunk, encoding?: BufferEncoding | WriteCallback, callback?: WriteCallback) => {
    const bodyless = res.statusCode === 204 || res.statusCode === 304;
    if (!body && !bodyless && !res.destroyed && !res.writableEnded) {
      res.flushHeaders();
      body = start();
    }
    const send = body?.write ?? write;
    return typeof encoding === "string"
      ? send(chunk, encoding, callback)
      : send(chunk, encoding ?? callback);
  };
  res.end = (chunk?: unknown, encoding?: BufferEncoding | (() => void), callback?: () => void) => {
    if (res.destroyed && !body) return res;
    const finish = body?.end ?? end;
    if (typeof encoding === "string") finish(chunk, encoding, callback);
    else finish(chunk, encoding ?? callback);
    return res;
  };

  const response = await toFetchResponse(res);
  if (!response.body || (!body && res.writableEnded) || res.destroyed) return response;
  // flushHeaders() can expose a response before the first write.
  body ??= start();
  return new Response(body.readable, response);
}
