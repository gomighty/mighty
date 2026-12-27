import { expect, it } from "vite-plus/test";

import { collectHead } from "#/render-request/head";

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

it("escapes URL attributes while keeping script and style source intact", () => {
  const url = '/assets/main?name="news"&copy;=1&x=&#42;';
  const css = 'p::after { content: "a < b & c"; }';
  const js = 'if (a < b && c > d) log("&amp;")';
  expect(
    collectHead(
      {
        styles: [
          { type: "external", src: url },
          { type: "inline", content: css },
        ],
        scripts: [
          { type: "external", value: url },
          { stage: "head-inline", children: js },
        ],
      },
      (file) => file,
    ),
  ).toEqual([
    '<link rel="stylesheet" href="/assets/main?name=&quot;news&quot;&amp;copy;=1&amp;x=&amp;#42;">',
    `<style>${css}</style>`,
    '<script type="module" src="/assets/main?name=&quot;news&quot;&amp;copy;=1&amp;x=&amp;#42;"></script>',
    `<script>${js}</script>`,
  ]);
});
