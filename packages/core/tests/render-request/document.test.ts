import { experimental_AstroContainer as Container } from "astro/container";
import { createComponent, render, renderHead } from "astro/runtime/server/index.js";
import { expect, it } from "vite-plus/test";

import { withHead, collectHead } from "#/render-request/head";

it("places managed styles before scripts and escapes URLs exactly once", async () => {
  const src = '/a.js?a="abc"&copy;=1&b=two';
  const assets = collectHead(
    {
      styles: [
        { type: "inline", content: "a > b {}" },
        { type: "external", src },
      ],
      scripts: [
        { type: "external", value: src },
        { stage: "head-inline", children: "a && b" },
      ],
    },
    (s) => s,
  );
  const page = createComponent(
    () => render`<html><head><title>News</title>${renderHead()}</head><body>OK</body></html>`,
  );
  const container = await Container.create();
  const html = await container.renderToString(withHead(page, assets), { partial: false });
  const url = "/a.js?a=&quot;abc&quot;&amp;copy;=1&amp;b=two";
  expect(html).toContain(
    `<title>News</title><style>a > b {}</style><link rel="stylesheet" href="${url}"><script type="module" src="${url}"></script><script>a && b</script></head>`,
  );
  expect(assets.scripts[0]?.props.src).toBe(src);
});
