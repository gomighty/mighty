export const SERVER_ENTRY_FILE = "entry.mjs";

export const PRERENDERED_PAGES_FILE = "prerendered-pages.mjs";

export function getDevCssModuleId(component: string): string {
  return `virtual:astro:dev-css:${component.replace(/\.astro$/, "@_@astro")}`;
}
