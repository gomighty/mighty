import { defaultTreeAdapter, parse, parseFragment, serialize } from "parse5";
import { expect, it } from "vite-plus/test";

import { renderDocument } from "#/render-request/head";
import { parseLargeTextDocument } from "#/render-request/parseLargeTextDocument";

const value = "🦊東京".repeat(17000);
const json = JSON.stringify({ value });
const script = (data: string, attrs = 'type="application/json"') =>
  `<script ${attrs}>${data}</script>`;

function expectFullParseOutput(content: string) {
  const asset = '<script type="module" src="/entry.js"></script>';
  const document = parse(content);
  const root = document.childNodes.find((node) => "tagName" in node);
  const head = root?.childNodes.find((node) => "tagName" in node);
  if (head?.tagName !== "head") throw new Error("Missing document head");
  for (const node of parseFragment(asset).childNodes) defaultTreeAdapter.appendChild(head, node);
  const doctype = document.childNodes.some((node) => node.nodeName === "#documentType");
  expect(renderDocument({ status: 200, content, head: [asset] })).toBe(
    (doctype ? "" : "<!DOCTYPE html>") + serialize(document),
  );
}

it.each([
  ["body JSON", `<body><p>Before</p>${script(json)}<p>After</p></body>`],
  [
    "head JSON-LD",
    `<!doctype html><head><title>T</title>${script(json, 'type="application/ld+json"')}</head><body>T</body>`,
  ],
  ["array with JSON escapes", script(JSON.stringify([value, "\n", "\\u003c", ">"]))],
])("restores raw script data for %s", (_, content) => {
  expect(parseLargeTextDocument(content)).not.toBeNull();
  expectFullParseOutput(content);
});

it.each([
  ["classic script", script(json, "")],
  ["JavaScript", script(json, "type=text/javascript")],
  ["module", script(json, "type=module")],
  ["import map", script(json, "type=importmap")],
  ["different MIME type", script(json, "type=application/manifest+json")],
  ["external script", script(json, "type=application/json src=/data")],
  ["duplicate type", script(json, "type=application/json type=module")],
  ["JSON scalar", script(JSON.stringify(value))],
  ["leading whitespace", script(` \n${json}`)],
  ["literal references", script(`["${value}&lt; &amp; &#39;"]`)],
  ["bare ampersand", script(`["${value}&"]`)],
  ["less-than sign", script(`["<${value}"]`)],
  ["markup near the end", script(`["${value}<b>"]`)],
  ["embedded end tag", script(`["${value}</ScRiPt><p>after</p>"]`)],
  ["line ending normalization", script(`[\r\n${json}]`)],
  ["missing end tag", `<script type=application/json>${json}`],
  ["malformed end tag", `<script type=application/json>${json}</script id=x>`],
  ["comment", `<!--${script(json)}-->`],
  ["nested script", `<div>${script(json)}</div>`],
  ["template", `<template>${script(json)}</template>`],
  ["table", `<table>${script(json)}</table>`],
  ["SVG", `<svg>${script(json)}</svg>`],
  ["foreign object", `<svg><foreignObject>${script(json)}</foreignObject></svg>`],
])("falls back to parse5 for %s", (_, content) => {
  expect(parseLargeTextDocument(content)).toBeNull();
  expectFullParseOutput(content);
});
