import { expect, it } from "vite-plus/test";

import { renderDocument } from "#/render-request/head";

it("keeps escaped markup and literal references distinct in large props", () => {
  const text = "&lt;script&gt;&amp;lt;&quot;&#39; 🦊 ".repeat(3000);
  const content = `<p>${text}</p>`;
  expect(renderDocument({ status: 200, content, head: [] })).toContain(`<body>${content}</body>`);
});
