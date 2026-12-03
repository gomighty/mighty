// Starlight 0.42 stopped shipping types for this virtual module.
// See https://github.com/withastro/starlight/pull/3572
declare module "virtual:starlight/user-config" {
  const config: import("@astrojs/starlight/types").StarlightConfig;
  export default config;
}
