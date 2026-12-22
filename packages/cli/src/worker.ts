import { handleAssetRequest, render } from "@gomighty/core/cloudflare/client";

import { sidecar } from "./sidecar";

export default { fetch: sidecar({ handleAssetRequest, render }) };
