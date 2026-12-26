import { defaultTreeAdapter } from "parse5";
import { assert, expect, it, onTestFinished, vi } from "vite-plus/test";

import { collectHead, renderDocument } from "#/render-request/head";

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

it("reuses production assets without attaching them to a request document", () => {
  const createFragment = vi.spyOn(defaultTreeAdapter, "createDocumentFragment");
  onTestFinished(() => createFragment.mockRestore());
  const style = { type: "inline", content: "a\r\nb\0" } as const;
  const head = collectHead(
    {
      styles: [style, style],
      scripts: [{ stage: "head-inline", children: 'const s = "</head>";' }],
    },
    (file) => file,
  );
  expect(Object.isFrozen(head)).toBe(true);
  expect(createFragment).not.toHaveBeenCalled();
  const render = (title: string) =>
    renderDocument({ status: 200, content: `<title>${title}</title>`, head });

  const assets = '<style>a\nb\uFFFD</style><script>const s = "</head>";</script>';
  expect(render("First")).toContain(`<title>First</title>${assets}</head>`);
  const result = createFragment.mock.results[0];
  assert(result?.type === "return");
  const fragment = result.value;
  expect(render("Second")).toContain(`<title>Second</title>${assets}</head>`);
  expect(createFragment).toHaveBeenCalledTimes(1);
  for (const asset of fragment.childNodes) expect(asset.parentNode).toBe(fragment);
});

it("leaves development tags unprepared even with no dev styles", () => {
  const head = collectHead({ styles: [], scripts: [] }, (file) => file, []);
  expect(Object.isFrozen(head)).toBe(false);
  const result = { status: 200, content: "<p>Hello</p>", head } as const;
  expect(renderDocument(result)).toContain("/@vite/client");
  Reflect.set(head, 0, "<style>b{}</style>");
  expect(renderDocument(result)).toContain("<style>b{}</style>");
});
