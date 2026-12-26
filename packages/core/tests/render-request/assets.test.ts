import { defaultTreeAdapter } from "parse5";
import { assert, expect, it, onTestFinished, vi } from "vite-plus/test";

import { collectHead, prepareHead, renderDocument } from "#/render-request/head";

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
  const createFragment = vi.spyOn(defaultTreeAdapter, "createDocumentFragment");
  onTestFinished(() => createFragment.mockRestore());
  const head = prepareHead([style, script, style]);
  expect(Object.isFrozen(head)).toBe(true);
  expect(createFragment).not.toHaveBeenCalled();
  const render = (title: string) =>
    renderDocument({ status: 200, content: `<title>${title}</title>`, head });

  const assets = `<style>a\nb\uFFFD</style>${script}`;
  expect(render("First")).toContain(`<title>First</title>${assets}</head>`);
  const result = createFragment.mock.results[0];
  assert(result?.type === "return");
  const fragment = result.value;
  expect(render("Second")).toContain(`<title>Second</title>${assets}</head>`);
  expect(createFragment).toHaveBeenCalledTimes(1);
  for (const asset of fragment.childNodes) expect(asset.parentNode).toBe(fragment);
});

it("reparses unprepared tags when their contents change", () => {
  const head = ["<style>a{}</style>"];
  const result = { status: 200, content: "<p>Hello</p>", head } as const;
  expect(renderDocument(result)).toContain("<style>a{}</style>");
  head[0] = "<style>b{}</style>";
  expect(renderDocument(result)).toContain("<style>b{}</style>");
});
