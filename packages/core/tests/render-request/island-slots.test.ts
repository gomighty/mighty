import { expect, it } from "vite-plus/test";

import { renderDocument } from "#/render-request/head";

it("keeps large slot content, serialized props and the island boundary together", () => {
  const text = "Research &amp; development 🦊 ".repeat(3000);
  const content = `<astro-island props="{&quot;title&quot;:[0,&quot;A &amp; B&quot;]}" ssr client="load" await-children><figure><astro-slot><p>${text}</p></astro-slot></figure><!--astro:end--></astro-island>`;
  expect(renderDocument({ status: 200, content, head: [] })).toContain(`<body>${content}</body>`);
});
