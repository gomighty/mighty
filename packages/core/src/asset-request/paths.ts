export const ASSET_MOUNT = "/__mighty__";
export const IMAGE_ROUTE = "/_image";

export function getImageEndpoint(base: string): string {
  return base.replace(/\/$/, "") + IMAGE_ROUTE;
}

export function isDevAsset(pathname: string): boolean {
  return (
    pathname === ASSET_MOUNT ||
    pathname.startsWith(`${ASSET_MOUNT}/`) ||
    pathname.startsWith("/@fs/") ||
    pathname === "/__open-in-editor"
  );
}
