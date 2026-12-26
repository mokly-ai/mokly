import fs from "node:fs";
import path from "node:path";

import type { Plugin } from "vite";

import { inside } from "./path-scope.js";

type Transform = Exclude<
  NonNullable<Plugin["transform"]>,
  { handler: unknown }
>;

let observer: ((file: string) => void) | undefined;
let installed = false;

/**
 * Report each public file that the lightningcss transformer reads. Vite reports
 * such a file with PostCSS, but its lightningcss resolver returns the file
 * without a report. So report it when Vite reads its bytes. The callbacks of the
 * transformer keep no async context, but one native transform runs at a time.
 */
export function reportPublicImports(transform: Transform): Transform {
  return async function (code, id, options) {
    const { css, publicDir } = this.environment.getTopLevelConfig();
    if (css.transformer !== "lightningcss" || !publicDir)
      return transform.call(this, code, id, options);
    observeReads();
    const reported = new Set<string>();
    observer = (file) => {
      if (reported.has(file) || !inside(publicDir, file)) return;
      reported.add(file);
      this.addWatchFile(file);
    };
    try {
      return await transform.call(this, code, id, options);
    } finally {
      observer = undefined;
    }
  };
}

function observeReads(): void {
  if (installed) return;
  installed = true;
  const read = fs.readFileSync;
  Object.defineProperty(fs, "readFileSync", {
    value: (...args: unknown[]): unknown => {
      const result: unknown = Reflect.apply(read, fs, args);
      if (typeof args[0] === "string") observer?.(path.normalize(args[0]));
      return result;
    },
  });
}
