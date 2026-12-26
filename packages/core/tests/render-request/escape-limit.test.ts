import { parse, serialize } from "parse5";
import { assert, expect, it } from "vite-plus/test";

import { parseLargeTextDocument } from "#/render-request/parseLargeTextDocument";

const sparse = "x".repeat(43) + "&amp;";

it("allows 4097 escapes at exactly one per 48 text code units", () => {
  const text = sparse.repeat(4097);
  const content = `<p>${text}</p>`;
  const document = parseLargeTextDocument(content);
  assert(document);
  expect(serialize(document)).toBe(serialize(parse(content)));
  expect(parseLargeTextDocument(`<p>${text.slice(1)}</p>`)).toBeNull();
});

it("still validates escapes after the first 4096", () => {
  const text = sparse.repeat(4096) + "x".repeat(48);
  expect(parseLargeTextDocument(`<p>${text}&#38;</p>`)).toBeNull();
});

it("caps even sparse text at 100,000 escapes", () => {
  const text = sparse.repeat(100_000);
  expect(parseLargeTextDocument(`<p>${text}</p>`)).not.toBeNull();
  expect(parseLargeTextDocument(`<p>${text}${sparse}</p>`)).toBeNull();
});
