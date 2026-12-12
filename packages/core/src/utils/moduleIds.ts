export const SERVER_ENTRY_FILE = "entry.mjs";

export const PRERENDERED_PAGES_FILE = "prerendered-pages.mjs";

export const PAGE_SCRIPT_ID = "astro:scripts/page.js";

export function getPageEntryModuleId(component: string): string {
  return `\u0000virtual:astro:page:${toVirtualModuleSuffix(component)}`;
}

export function getDevCssModuleId(component: string): string {
  return `virtual:astro:dev-css:${toVirtualModuleSuffix(component)}`;
}

function toVirtualModuleSuffix(component: string): string {
  return component.replace(/\.astro$/, "@_@astro");
}
