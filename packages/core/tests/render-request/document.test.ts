import { expect, it } from "vite-plus/test";

import { renderDocument } from "#/render-request/head";

const style = "<style>p{color:red}</style>";
const script = '<script type="module" src="/app.js"></script>';
const tags = style + script;
const render = (content: string) =>
  renderDocument({ status: 200, content, head: [style, script, style] });

it("wraps a large bare fragment without changing its text", () => {
  const body = `<p>${"Article 🦊 ".repeat(10000)}</p>`;
  expect(render(body)).toBe(`<!DOCTYPE html><html><head>${tags}</head><body>${body}</body></html>`);
});

it("keeps a comment outside html and puts assets after the authored head", () => {
  const authored =
    '<title>Report</title>\n<!-- a --><style>p{color:blue}</style><script>window.s="</head>"</script>';
  const body = "<p>hi</p><style>p{color:green}</style><script>start()</script>";
  expect(render(`<!doctype html><!--top-->${authored}${body}`)).toBe(
    `<!DOCTYPE html><!--top--><html><head>${authored}${tags}</head><body>${body}</body></html>`,
  );
});

it("keeps explicit attributes and a body-only template", () => {
  const body = '<body class="app"><template><title>inner</title></template></body>';
  expect(render(`<html lang="en"><head id="h"><meta charset="utf-8"></head>${body}</html>`)).toBe(
    `<!DOCTYPE html><html lang="en"><head id="h"><meta charset="utf-8">${tags}</head>${body}</html>`,
  );
});

it("adds a head before an explicit body without nesting another body", () => {
  expect(render('<html lang="es"><body dir="rtl">hi</body></html>')).toBe(
    `<!DOCTYPE html><html lang="es"><head>${tags}</head><body dir="rtl">hi</body></html>`,
  );
});

it("stops promoting head elements when the body begins", () => {
  const body = "Hello<script>start()</script><style>p{color:blue}</style>";
  expect(render(body)).toBe(`<!DOCTYPE html><html><head>${tags}</head><body>${body}</body></html>`);
});
