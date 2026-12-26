import { assert, expect, it } from "vite-plus/test";

import { collectHead, renderDocument, type PageHead } from "#/render-request/head";

it("serializes route styles and scripts in order, including only head-inline stage scripts", () => {
  const head = collectHead(
    {
      styles: [
        { type: "external", src: "theme.css?a=1&b=2" },
        { type: "inline", content: "p > a { color: red }" },
      ],
      scripts: [
        { type: "inline", value: "a && b" },
        { stage: "page", children: "skip()" },
        { stage: "head-inline", children: "init()" },
        { type: "external", value: "app.js" },
      ],
    },
    (file) => "/assets/" + file,
  );
  expect(head).toEqual([
    '<link rel="stylesheet" href="/assets/theme.css?a=1&amp;b=2">',
    "<style>p > a { color: red }</style>",
    '<script type="module">a && b</script>',
    "<script>init()</script>",
    '<script type="module" src="/assets/app.js"></script>',
  ]);
});

it("reuses parsed assets without attaching them to a request document", () => {
  const style = "<style>a\r\nb\0</style>";
  const script = '<script>const s = "</head>";</script>';
  const head: PageHead = { tags: [style, script, style] };
  const render = (title: string) =>
    renderDocument({ status: 200, content: `<title>${title}</title>`, head: head.tags }, head);

  const assets = `<style>a\nb\uFFFD</style>${script}`;
  expect(render("First")).toContain(`<title>First</title>${assets}</head>`);
  const { fragment } = head;
  assert(fragment);
  expect(render("Second")).toContain(`<title>Second</title>${assets}</head>`);
  expect(head.fragment).toBe(fragment);
  for (const asset of fragment.childNodes) expect(asset.parentNode).toBe(fragment);
});
