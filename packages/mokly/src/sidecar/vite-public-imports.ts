import path from "node:path";

import type { Plugin } from "vite";

import { inside } from "./path-scope.js";

type Transform = Exclude<
  NonNullable<Plugin["transform"]>,
  { handler: unknown }
>;

/**
 * Report each public file that the lightningcss transformer reads. Vite reports
 * such a file with PostCSS, but its lightningcss resolver returns the file
 * without a report. The source map names each file that the transformer read, so
 * ask for one, and drop it from the result when the setup asks for none.
 */
export function reportPublicImports(transform: Transform): Transform {
  return async function (code, id, options) {
    const { css, publicDir, root } = this.environment.getTopLevelConfig();
    if (css.transformer !== "lightningcss" || !publicDir)
      return transform.call(this, code, id, options);
    const { devSourcemap } = css;
    css.devSourcemap = true;
    try {
      const result = await transform.call(this, code, id, options);
      if (!result || typeof result === "string") return result;
      const { map } = result;
      if (map && typeof map === "object" && "sources" in map)
        for (const source of map.sources ?? []) {
          const file = source && path.resolve(root, source);
          if (file && inside(publicDir, file)) this.addWatchFile(file);
        }
      return devSourcemap ? result : { ...result, map: null };
    } finally {
      css.devSourcemap = devSourcemap;
    }
  };
}
