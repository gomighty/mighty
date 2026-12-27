import { expect, it } from "vite-plus/test";

import { renderDocument } from "#/render-request/head";

it("keeps JSON-LD before injected assets and JSON data inside the body", () => {
  const data = JSON.stringify({ title: "R&D 🦊 東京 ".repeat(9000), label: "&lt;example&gt;" });
  const metadata = `<script type="application/ld+json">${data}</script>`;
  const body = `<main><script type="application/json">${data}</script></main>`;
  const asset = '<script type="module" src="/entry.js"></script>';
  expect(renderDocument({ status: 200, content: metadata + body, head: [asset] })).toBe(
    `<!DOCTYPE html><html><head>${metadata}${asset}</head><body>${body}</body></html>`,
  );
});
