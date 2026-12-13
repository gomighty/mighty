import { expect, it } from "vite-plus/test";

import { collectHead } from "#/render-request/assets";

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
