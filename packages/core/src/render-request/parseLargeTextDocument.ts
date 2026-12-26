import { type DefaultTreeAdapterTypes, defaultTreeAdapter, ErrorCodes, html, parse } from "parse5";

const textContainers = new Set([
  "article",
  "blockquote",
  "code",
  "div",
  "figcaption",
  "figure",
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
  // Leave markup, references and characters subject to preprocessing to parse5.
  const text = content.slice(start, end);
  const sample = /^\S/u.exec(text)?.[0];
  if (
    !sample ||
    text.includes("<") ||
    text.includes("&") ||
    text.includes("\r") ||
    text.includes("\0") ||
    !text.isWellFormed()
  )
    return null;

  const errors: ErrorCodes[] = [];
  const document = parse(content.slice(0, start) + sample + content.slice(end), {
    sourceCodeLocationInfo: true,
    onParseError: ({ code }) => errors.push(code),
  });
  // Astro fragments commonly omit the doctype.
  if (errors.some((code) => code !== ErrorCodes.missingDoctype)) return null;

  // Follow only ordinary HTML containers in the body. Check siblings too,
  // since table error recovery can move content in front of the table.
  let container: DefaultTreeAdapterTypes.Element | undefined;
  const pending = [...document.childNodes];
  for (const node of pending) {
    if (!("tagName" in node) || node.namespaceURI !== html.NS.HTML) continue;
    // Traverse Astro wrappers without treating their own text as eligible.
    if (node.tagName === "astro-island" || node.tagName === "astro-slot") {
      pending.push(...node.childNodes);
      continue;
    }
    if (node.tagName === "table") return null;
    if (textContainers.has(node.tagName)) {
      if (node.sourceCodeLocation?.startTag?.endOffset === start) container = node;
    } else if (node.tagName !== "html" && node.tagName !== "body") continue;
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
  child.value = text;
  return document;
}
