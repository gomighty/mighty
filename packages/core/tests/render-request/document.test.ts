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
  ["space before an escape", `<p> &amp;${prose}</p>`, true],
  ["HTML whitespace before Unicode", `<p>\n\t\f 🦊${prose}</p>`, true],
  ["indented pre", `<pre>    ${prose}</pre>`, true],
  ["newline after indentation in pre", `<pre> \n\n${prose}</pre>`, true],
  ["the whitespace limit", `<p>${" ".repeat(64)}${prose}</p>`, true],
  ["multiple initial newlines in pre", `<pre>\n\n${prose}</pre>`, false],
  ["carriage return", `<p> \r\n${prose}</p>`, false],
  ["non-breaking space", `<p> \u00a0${prose}</p>`, false],
  ["vertical tab", `<p>\v${prose}</p>`, false],
  ["only whitespace", `<p>${" ".repeat(65536)}</p>`, false],
  ["unsupported escape", `<p> &nbsp;${prose}</p>`, false],
  ["missing end tag after indentation", `<p> ${prose}`, false],
] as const)("matches parse5 for leading whitespace with %s", (_, content, eligible) => {
  expect(parseLargeTextDocument(content) !== null).toBe(eligible);
  expectFullParseOutput(content);
});

it.each([
  ["implied head and repeated text", `<title>T</title><p>T</p><p>${prose}</p><p>T</p>`],
  [
    "doctype, attributes, comments and raw text",
    `<!doctype HTML><!-- </head> --><html lang=en><head><script>let s = "</head>"</script>
     <style>p::before { content: "</head>" }</style></head><body>
     <p title="</head> &amp; &#34;" hidden>${prose}</p></body></html>`,
  ],
  ["Unicode and text escaping", `<p>🦊${prose}\u00a0 > 東京</p>`],
  ["escaped markup", `<p>&lt;/p&gt;&lt;script&gt;alert(&#39;x&#39;)&lt;/script&gt;${prose}</p>`],
  ["literal references", `<p>&amp;lt;${prose}&amp;amp; &amp;#39; &amp;quot; &amp;gt;</p>`],
  ["escaped prose in pre", `<pre>🦊 &quot;R&amp;D&quot;\n${prose}\u00a0東京 &lt; 5</pre>`],
  ["the reference limit", `<p>${"&amp;".repeat(4096)}${prose}</p>`],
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
  ["paragraph moved outside a table", `<table><p>R&amp;D ${prose}</p></table>`],
  ["foreign content", `<svg><foreignObject><p>${prose}</p></foreignObject></svg>`],
  ["textarea contents", `<textarea>&lt;p&gt;${prose}</textarea>`],
  ["template contents", `<template><p>${prose}</p></template>`],
  ["attribute resembling an element", `<div title="<p>${prose}</p>">T</div>`],
  ["comment resembling an element", `<!-- <p>${prose}</p> --><p>T</p>`],
  ["script contents", `<script>const html = '<p>${prose}&amp;</p>'</script>`],
  ["raw style text", `<style>/* ${prose} > */</style>`],
  ["character references", `<p>${prose}&lt;x&gt; &amp; &#x41;</p>`],
  ["other decimal reference", `<p>${prose}&#38;</p>`],
  ["other named reference", `<p>${prose}&apos;</p>`],
  ["unknown reference", `<p>&amp;${prose}&unknown;</p>`],
  ["missing semicolon", `<p>${prose}&amp</p>`],
  ["incomplete reference", `<p>${prose}&quo</p>`],
  ["bare ampersand", `<p>${prose}R&D</p>`],
  ["over the reference limit", `<p>${"&amp;".repeat(4097)}${prose}</p>`],
  ["dense escaping", `<p>${"&lt;&gt;&#39;&amp;&quot;".repeat(10000)}</p>`],
  ["over the whitespace limit", `<p>${" ".repeat(65)}${prose}&amp;</p>`],
  ["line ending normalization", `<p>${prose}\r\n\r</p>`],
  ["a null character", `<p>${prose}\0</p>`],
  ["an isolated surrogate", `<p>${prose}\udc00</p>`],
  ["leading newline in pre", `<pre>\n${prose}&amp;</pre>`],
  ["foster parenting", `<table>${prose}</table>`],
  ["missing end tag", `<p>${prose}`],
  ["markup within the text", `<p>${prose}<br>${prose}</p>`],
])("falls back to a full parse for %s", (_, content) => {
  expect(parseLargeTextDocument(content)).toBeNull();
  expectFullParseOutput(content);
});
