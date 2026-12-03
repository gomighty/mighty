// Starlight 0.42 stopped shipping types for this virtual module.
// See https://github.com/withastro/starlight/pull/3572
declare module "virtual:starlight/user-config" {
  import type { StarlightConfig } from "@astrojs/starlight/types";

  const config: StarlightConfig;
  export default config;
}
