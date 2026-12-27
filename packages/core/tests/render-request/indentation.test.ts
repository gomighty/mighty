import { expect, it } from "vite-plus/test";

import { renderDocument } from "#/render-request/head";

it("preserves indentation and blank lines before escaped text in a large pre", () => {
  const text = "    \n\n\t&amp; " + "Sample 🦊 ".repeat(8000);
  const content = `<pre>${text}</pre>`;
  expect(renderDocument({ status: 200, content, head: [] })).toContain(`<body>${content}</body>`);
});
