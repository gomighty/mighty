declare module "virtual:astro:dev-css-all" {
  export const devCSSMap: Map<
    string,
    () => Promise<{ css: Set<{ id: string; url: string; content: string }> }>
  >;
}
