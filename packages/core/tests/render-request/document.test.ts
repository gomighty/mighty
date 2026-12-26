import { defaultTreeAdapter, parse, parseFragment, serialize } from "parse5";
import { expect, it } from "vite-plus/test";

import { renderDocument } from "#/render-request/head";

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

it.each([
  ["implied head and repeated text", `<title>T</title><p>T</p><p>${prose}</p><p>T</p>`],
  [
    "doctype, attributes, comments and raw text",
    `<!doctype HTML><!-- </head> --><html lang=en><head><script>let s = "</head>"</script>
     <style>p::before { content: "</head>" }</style></head><body>
     <p title="</head> &amp; &#34;" hidden>${prose}</p></body></html>`,
  ],
  ["Unicode and text escaping", `<p>🦊${prose}\u00a0 > 東京</p>`],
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
  ["misnested elements", `<b><i><p>${prose}</p></b></i>`],
  ["foster parenting", `<table>${prose}</table>`],
  ["missing end tag", `<p>${prose}`],
  ["markup within the text", `<p>${prose}<br>${prose}</p>`],
])("matches parse5 for large documents with %s", (_, content) => {
  expect(renderDocument({ status: 200, content, head: [style, style] })).toBe(reference(content));
});
