export function unusedPublicDir(root: URL): URL {
  return new URL(".astro/.unused-public-dir-for-mighty/", root);
}
