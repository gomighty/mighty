export type { SharedContext } from "../../src/types";

declare module "../../src/types" {
  interface SharedContext {
    user?: string;
    reqId?: string;
    author?: { displayName(): string };
  }
}
