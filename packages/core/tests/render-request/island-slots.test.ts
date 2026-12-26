import { parse, serialize } from "parse5";
import { expect, it } from "vite-plus/test";

import { renderDocument } from "#/render-request/head";
import { parseLargeTextDocument } from "#/render-request/parseLargeTextDocument";

const style = "<style>p { color: red }</style>";
const prose = "The quick brown fox, ".repeat(3500);

function reference(content: string) {
  return "<!DOCTYPE html>" + serialize(parse(`<head>${style}</head><body>${content}</body>`));
}

function island(slot: string) {
  return `<astro-island uid="abc" component-url="/Panel.js" props="{&quot;title&quot;:[0,&quot;A &amp; B&quot;]}" ssr client="load" await-children>
    <figure><astro-slot>${slot}</astro-slot></figure><!--astro:end--></astro-island>`;
}

it("restores paragraph text inside a hydrated React slot", () => {
  const content = island(`<p>🦊${prose} > 東京</p>`);
  expect(parseLargeTextDocument(content)).not.toBeNull();
  expect(renderDocument({ status: 200, content, head: [style, style] })).toBe(reference(content));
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
  expect(renderDocument({ status: 200, content, head: [style, style] })).toBe(reference(content));
});
