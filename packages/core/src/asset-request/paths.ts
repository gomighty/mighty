export const ASSET_MOUNT = "/__mighty__";

export function isDevAsset(pathname: string): boolean {
  return (
    pathname === ASSET_MOUNT ||
    pathname.startsWith(`${ASSET_MOUNT}/`) ||
    pathname.startsWith("/@fs/") ||
    pathname === "/__open-in-editor"
  );
}

export const IMAGE_ROUTE = "/_image";

export function imageRoute(trailingSlash: string): string {
  return trailingSlash === "always" ? IMAGE_ROUTE + "/" : IMAGE_ROUTE;
}

export function assetKind(request: Request): "image" | "development" | "file" | undefined {
  if (request.method !== "GET" && request.method !== "HEAD") return undefined;
  const { pathname } = new URL(request.url);
  if (pathname.endsWith(IMAGE_ROUTE) || pathname.endsWith(IMAGE_ROUTE + "/")) return "image";
  if (isDevAsset(pathname)) return "development";
  if (/\.[^/]+$/.test(pathname)) return "file";
  return undefined;
}
