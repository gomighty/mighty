import { unescape as unescapeHTML } from "html-escaper";
import { type DefaultTreeAdapterTypes, defaultTreeAdapter, ErrorCodes, html, parse } from "parse5";

const astroEscapes = ["&amp;", "&lt;", "&gt;", "&quot;", "&#39;"];

const textContainers = new Set([
  "article",
  "div",
  "li",
  "main",
  "ol",
  "p",
  "pre",
  "section",
  "span",
  "ul",
]);

// Avoid tokenizing a large plain-text prop one character at a time. Bound the
// surrounding markup so a failed attempt with source locations stays cheap.
export function parseLargeTextDocument(content: string): DefaultTreeAdapterTypes.Document | null {
  if (content.length < 64 * 1024) return null;

  const margin = 8 * 1024;
  const start = content.lastIndexOf(">", margin - 1) + 1;
  const end = content.indexOf("<", margin);
  if (!start || end < content.length - margin) return null;

  // Keep a non-whitespace character to trigger the same tree construction.
  const text = content.slice(start, end);
  const sample = /^\S/u.exec(text)?.[0];
  if (
    !sample ||
    text.includes("<") ||
    text.includes("\r") ||
    text.includes("\0") ||
    !text.isWellFormed()
  )
    return null;

  // Only decode complete Astro escapes. Bound the temporary allocations
  // from html-escaper's replacement callback on densely escaped input.
  let references = 0;
  for (let i = text.indexOf("&"); i !== -1; i = text.indexOf("&", i + 1)) {
    references++;
    if (references > 4096 || !astroEscapes.some((escape) => text.startsWith(escape, i)))
      return null;
  }

  const errors: ErrorCodes[] = [];
  const document = parse(content.slice(0, start) + sample + content.slice(end), {
    sourceCodeLocationInfo: true,
    onParseError: ({ code }) => errors.push(code),
  });
  // Astro fragments commonly omit the doctype.
  if (errors.some((code) => code !== ErrorCodes.missingDoctype)) return null;

  // Check siblings too, since table error recovery can move content in
  // front of the table.
  let container: DefaultTreeAdapterTypes.Element | undefined;
  const pending = [...document.childNodes];
  for (const node of pending) {
    if (!("tagName" in node) || node.namespaceURI !== html.NS.HTML) continue;
    if (node.tagName === "table") return null;
    if (textContainers.has(node.tagName) || node.tagName === "script") {
      if (node.sourceCodeLocation?.startTag?.endOffset === start) container = node;
    } else if (node.tagName !== "html" && node.tagName !== "head" && node.tagName !== "body")
      continue;
    pending.push(...node.childNodes);
  }

  // Delimiters can also occur in attributes and comments. Require one text
  // node exactly between the container's own start and end tags.
  if (!container) return null;
  const child = container.childNodes[0];
  if (
    container.childNodes.length !== 1 ||
    !child ||
    !defaultTreeAdapter.isTextNode(child) ||
    child.value !== sample ||
    child.sourceCodeLocation?.startOffset !== start ||
    child.sourceCodeLocation.endOffset !== start + sample.length ||
    container.sourceCodeLocation?.endTag?.startOffset !== start + sample.length
  )
    return null;

  // Script data is raw text. Never decode character references here.
  if (container.tagName === "script") {
    const parent = container.parentNode?.nodeName;
    const type = container.attrs.find((attr) => attr.name === "type")?.value;
    const object = text.startsWith("{") && text.endsWith("}");
    const array = text.startsWith("[") && text.endsWith("]");
    if (
      (parent !== "head" && parent !== "body") ||
      (type !== "application/json" && type !== "application/ld+json") ||
      container.attrs.some((attr) => attr.name === "src") ||
      references ||
      (!object && !array)
    )
      return null;
    child.value = text;
    return document;
  }

  // Decode once into the verified text node. parse5 escapes it on serialization.
  child.value = references ? unescapeHTML(text) : text;
  return document;
}
