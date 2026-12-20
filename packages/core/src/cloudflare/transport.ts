import type { MightyRenderResult } from "#/types";

export type Reply<T = MightyRenderResult> =
  | { result: T }
  | { error: Pick<Error, "name" | "message" | "stack"> };

export type AssetReply = Reply<Response | { viteUrl: string } | undefined>;

export function failure(error: unknown): Reply<never> {
  const err = error instanceof Error ? error : new Error(String(error));
  return { error: { name: err.name, message: err.message, stack: err.stack } };
}

export function unwrap<T>(reply: Reply<T>): T {
  if ("error" in reply) throw Object.assign(new Error(reply.error.message), reply.error);
  return reply.result;
}
