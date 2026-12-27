import { expect, it } from "vite-plus/test";

import { renderDocument } from "#/render-request/head";

it("preserves preformatted code and figure captions inside a blockquote", () => {
  const code = "    if (x &lt; y) print(x);\n".repeat(3000);
  const content = `<blockquote><figure><pre><code>\n${code}</code></pre><figcaption>Example</figcaption></figure></blockquote>`;
  expect(renderDocument({ status: 200, content, head: [] })).toContain(`<body>${content}</body>`);
});
