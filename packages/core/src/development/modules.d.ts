declare module "virtual:astro:dev-css-all" {
  export type DevStyle = { id: string; url: string; content: string };
  export const devCSSMap: Map<string, () => Promise<{ css: Set<DevStyle> }>>;
}
