import { expect, it } from "vite-plus/test";

import { renderDocument } from "#/render-request/head";

it("keeps sparse references intact through the end of a long paragraph", () => {
  const text = "Research &amp; development in a long article. ".repeat(20000);
  const content = `<p>${text}&amp;lt;end&amp;gt;</p>`;
  expect(renderDocument({ status: 200, content, head: [] })).toContain(`<body>${content}</body>`);
});
