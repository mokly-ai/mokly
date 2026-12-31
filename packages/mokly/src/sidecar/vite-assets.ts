import type { Plugin } from "vite";

import { assetToken, assetType } from "./asset-imports.js";
import { nextImageAssetQuery } from "./storybook-vite-next-images.js";
import { recordViteInput } from "./vite-inputs.js";
import type { ViteInputs } from "./vite-plugin.js";
import { viteFile } from "./vite-urls.js";

/** Other queries select the setup's loaders, such as raw text or SVGR. */
export function viteAssetFile(id: string): string | undefined {
  const file = viteFile(id);
  if (!file || !assetType(file)) return;
  const suffix = id.match(/[?#].*$/u)?.[0];
  if (
    !suffix ||
    suffix === nextImageAssetQuery ||
    /^\?(?:url|no-inline)(?:&(?:url|no-inline))*$/u.test(suffix)
  )
    return file;
}

/** Give URL imports stable tokens before the setup can inline the asset. */
export function moklyViteAssetPlugin(current: () => ViteInputs): Plugin {
  return {
    name: "mokly-assets",
    enforce: "pre",
    load: {
      order: "pre",
      async handler(id) {
        const file = viteAssetFile(id);
        if (!file) return;
        const input = current();
        const confined = await input.paths.resolve(file);
        await recordViteInput(input, confined);
        const token = assetToken(input.paths.name(confined));
        return {
          code: `export default ${JSON.stringify(token)};`,
          moduleType: "js",
        };
      },
    },
  };
}
