import { defaultTreeAdapter, parse, parseFragment, serialize } from "parse5";
import { expect, it } from "vite-plus/test";

import { renderDocument } from "#/render-request/head";
import { parseLargeTextDocument } from "#/render-request/parseLargeTextDocument";

const style = "<style>p { color: red }</style>";
const prose = "The quick brown fox, ".repeat(3500);

// Use a full parse as the reference, including HTML error recovery.
function reference(content: string) {
  const document = parse(content);
  const root = document.childNodes.find((node) => "tagName" in node);
  const head = root?.childNodes.find((node) => "tagName" in node);
  if (head?.tagName !== "head") throw new Error("Missing document head");
  for (const asset of parseFragment(style).childNodes) defaultTreeAdapter.appendChild(head, asset);
  const doctype = document.childNodes.some((node) => node.nodeName === "#documentType");
  return (doctype ? "" : "<!DOCTYPE html>") + serialize(document);
}

function expectFullParseOutput(content: string) {
  expect(renderDocument({ status: 200, content, head: [style, style] })).toBe(reference(content));
}

it.each([
  ["preformatted code", `<pre>\n<code>🦊${prose}\t> 東京\u00a0\n</code></pre>`, true],
  ["blockquote closing a paragraph", `<p>intro<blockquote>${prose}</blockquote></p>`, true],
  ["figure text", `<figure>${prose}</figure>`, true],
  [
    "nested caption",
    `<blockquote><figure><figcaption>${prose}</figcaption></figure></blockquote>`,
    true,
  ],
  ["misnested code", `<code><p>${prose}</code>after</p>`, false],
  ["reconstructed code", `<p><code>before</p><blockquote>${prose}</blockquote></code>`, false],
  ["leading whitespace in code", `<pre><code>\n${prose}</code></pre>`, false],
  ["line endings in a caption", `<figure><figcaption>${prose}\r\n</figcaption></figure>`, false],
  ["code moved outside a table", `<table><code>${prose}</code></table>`, false],
] as const)("matches parse5 for %s", (_, content, eligible) => {
  expect(parseLargeTextDocument(content) !== null).toBe(eligible);
  expectFullParseOutput(content);
});

it.each([
  // Total length, prefix length, suffix length, eligible for the fast path.
  [65535, 3, 4, false],
  [65536, 3, 4, true],
  [65537, 8192, 8192, true],
  [65537, 8193, 8192, false],
  [65537, 8192, 8193, false],
] as const)(
  "checks %i code units with %i before and %i after the text",
  (size, before, after, eligible) => {
    const text = "x".repeat(size - before - after);
    const content = "<p>".padStart(before) + text + "</p>".padEnd(after);
    expect(parseLargeTextDocument(content) !== null).toBe(eligible);
    expectFullParseOutput(content);
  },
);

it.each([
  ["implied head and repeated text", `<title>T</title><p>T</p><p>${prose}</p><p>T</p>`],
  [
    "doctype, attributes, comments and raw text",
    `<!doctype HTML><!-- </head> --><html lang=en><head><script>let s = "</head>"</script>
     <style>p::before { content: "</head>" }</style></head><body>
     <p title="</head> &amp; &#34;" hidden>${prose}</p></body></html>`,
  ],
  ["Unicode and text escaping", `<p>🦊${prose}\u00a0 > 東京</p>`],
  ["nested containers", `<main><article><div><p>${prose}</p></div></article></main>`],
])("restores text and matches parse5 for %s", (_, content) => {
  expect(parseLargeTextDocument(content)).not.toBeNull();
  expectFullParseOutput(content);
});

it.each([
  ["misnested elements", `<b><i><p>${prose}</p></b></i>`],
  ["duplicate attributes", `<p a=1 a=2>${prose}</p>`],
  ["invalid end tag", `<p>${prose}</p id=x>`],
  ["unclosed comment", `<p>${prose}</p><!--`],
  ["unterminated attribute", `<p>${prose}</p><a href="`],
  ["paragraph moved outside a table", `<table><p>${prose}</p></table>`],
  ["foreign content", `<svg><foreignObject><p>${prose}</p></foreignObject></svg>`],
  ["textarea contents", `<textarea>${prose}</textarea>`],
  ["template contents", `<template><p>${prose}</p></template>`],
  ["attribute resembling an element", `<div title="<p>${prose}</p>">T</div>`],
  ["comment resembling an element", `<!-- <p>${prose}</p> --><p>T</p>`],
  ["script contents", `<script>const html = '<p>${prose}</p>'</script>`],
  ["raw style text", `<style>/* ${prose} > */</style>`],
  ["character references", `<p>${prose}&lt;x&gt; &amp; &#x41;</p>`],
  ["line ending normalization", `<p>${prose}\r\n\r</p>`],
  ["a null character", `<p>${prose}\0</p>`],
  ["an isolated surrogate", `<p>${prose}\udc00</p>`],
  ["leading newline in pre", `<pre>\n${prose}</pre>`],
  ["foster parenting", `<table>${prose}</table>`],
  ["missing end tag", `<p>${prose}`],
  ["markup within the text", `<p>${prose}<br>${prose}</p>`],
])("falls back to a full parse for %s", (_, content) => {
  expect(parseLargeTextDocument(content)).toBeNull();
  expectFullParseOutput(content);
});

function island(slot: string) {
  return `<astro-island uid="abc" component-url="/Panel.js" props="{&quot;title&quot;:[0,&quot;A &amp; B&quot;]}" ssr client="load" await-children>
    <figure><astro-slot>${slot}</astro-slot></figure><!--astro:end--></astro-island>`;
}

it("restores paragraph text inside a hydrated React slot", () => {
  const content = island(`<p>🦊${prose} > 東京</p>`);
  expect(parseLargeTextDocument(content)).not.toBeNull();
  expectFullParseOutput(content);
});

it("matches parse5 for escaped text inside a hydrated React slot", () => {
  const content = island(`<p>&lt;/p&gt; ${prose}R&amp;D</p>`);
  expect(renderDocument({ status: 200, content, head: [style] })).toBe(reference(content));
});

it.each([
  ["direct island text", `<astro-island>${prose}</astro-island>`],
  ["direct slot text", island(prose)],
  ["lookalike wrapper", island(`<astro-slot-extra><p>${prose}</p></astro-slot-extra>`)],
  ["foreign content", island(`<svg><foreignObject><p>${prose}</p></foreignObject></svg>`)],
  ["markup in props", `<astro-island props="<p>${prose}</p>"></astro-island>`],
  ["duplicate slot attributes", `<astro-slot name="a" name="b"><p>${prose}</p></astro-slot>`],
  ["missing paragraph end tag", island(`<p>${prose}`)],
  ["table recovery", island(`<table><p>${prose}</p></table>`)],
  ["script", island(`<script>"<p>${prose}</p>"</script>`)],
  ["JSON script", island(`<script type="application/json">["${prose}"]</script>`)],
  ["style", island(`<style>/* <p>${prose}</p> */</style>`)],
])("falls back to a full parse for %s in Astro wrappers", (_, content) => {
  expect(parseLargeTextDocument(content)).toBeNull();
  expectFullParseOutput(content);
});
