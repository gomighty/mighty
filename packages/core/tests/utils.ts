import { type DefaultTreeAdapterTypes, parse, parseFragment, serialize } from "parse5";

type Query = { html: string; tag: string; fragment: boolean };

function matchingElements({ html, tag, fragment }: Query): DefaultTreeAdapterTypes.Element[] {
  const matches: DefaultTreeAdapterTypes.Element[] = [];
  function visit(parent: DefaultTreeAdapterTypes.ParentNode) {
    for (const child of parent.childNodes) {
      if (!("tagName" in child)) continue;
      if (child.tagName === tag) matches.push(child);
      visit(child);
    }
  }
  visit(fragment ? parseFragment(html) : parse(html));
  return matches;
}

export function getContentFromMatchingTags(query: Query): string[] {
  return matchingElements(query).map((element) => serialize(element));
}

export function getMatchingTags(query: Query): { properties: Record<string, string> }[] {
  return matchingElements(query).map(({ attrs }) => ({
    properties: Object.fromEntries(attrs.map(({ name, value }) => [name, value])),
  }));
}
