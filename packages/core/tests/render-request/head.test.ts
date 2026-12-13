import { expect, it } from "vite-plus/test";

import { renderHead, type MightyPartialResult } from "#/index";

function partial(...head: string[]): MightyPartialResult {
  return { status: 200, content: "", head };
}

it("keeps the first occurrence of each head asset in argument order", () => {
  const nav = '<link rel="stylesheet" href="/nav.css">';
  const posts = '<link rel="stylesheet" href="/posts.css">';
  const shared = '<script src="/shared.js"></script>';
  const a = partial(nav, shared);
  const b = partial(posts, shared);

  expect(renderHead(a, b, a)).toBe(nav + shared + posts);
  expect(renderHead(b, a)).toBe(posts + shared + nav);
});

it("deduplicates complete tags, preserving distinct Vite IDs, attributes and content", () => {
  const styles = [
    '<style data-vite-dev-id="a">p{color:red}</style>',
    '<style data-vite-dev-id="b">p{color:red}</style>',
    '<style data-vite-dev-id="a">p{color:tan}</style>',
  ];
  const script = '<script src="/app.js"></script>';
  const module = '<script type="module" src="/app.js"></script>';
  expect(renderHead(partial(script, ...styles), partial(...styles, module, script))).toBe(
    script + styles.join("") + module,
  );
});
