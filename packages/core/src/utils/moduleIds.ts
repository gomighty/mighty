export const SERVER_ENTRY_FILE = "entry.mjs";

export const PRERENDERED_PAGES_FILE = "prerendered-pages.mjs";

export const PAGE_SCRIPT_ID = "astro:scripts/page.js";

/**
 * Astro's internal module for a page's entry in the server build. Astro doesn't export these IDs,
 * so they can change between Astro versions.
 */
export function getPageEntryModuleId(component: string): string {
  return `\u0000virtual:astro:page:${toVirtualModuleSuffix(component)}`;
}

export function getDevCssModuleId(component: string): string {
  return `virtual:astro:dev-css:${toVirtualModuleSuffix(component)}`;
}

function toVirtualModuleSuffix(component: string): string {
  return component.replace(/\.astro$/, "@_@astro");
}
