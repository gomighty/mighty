import type { Connect } from "vite";

import { ASSET_MOUNT, isDevAsset } from "./paths.ts";

export const mountDevAsset: Connect.NextHandleFunction = (req, _res, next) => {
  const pathname = req.url?.split("?")[0];
  if (pathname && isDevAsset(pathname) && !pathname.startsWith(ASSET_MOUNT)) {
    req.url = ASSET_MOUNT + req.url;
  }
  next();
};
