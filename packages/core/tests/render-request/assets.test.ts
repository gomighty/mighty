import { expect, it } from "vite-plus/test";

import { collectHead } from "#src/render-request/head";

it("returns unescaped asset descriptors in source order for partials", () => {
  const url = 'theme.css?name="news"&copy;=1';
  const head = collectHead(
    {
      styles: [
        { type: "external", src: url },
        { type: "inline", content: "p > a { color: red }" },
      ],
      scripts: [
        { type: "inline", value: "a && b" },
        { stage: "page", children: "skip()" },
        { stage: "head-inline", children: "init()" },
        { type: "external", value: "app.js?a=1&b=2" },
      ],
    },
    (file) => "/assets/" + file,
  );
  expect(head).toEqual({
    styles: [
      { props: { rel: "stylesheet", href: "/assets/" + url }, children: "" },
      { props: {}, children: "p > a { color: red }" },
    ],
    scripts: [
      { props: { type: "module" }, children: "a && b" },
      { props: {}, children: "init()" },
      { props: { type: "module", src: "/assets/app.js?a=1&b=2" }, children: "" },
    ],
  });
});
