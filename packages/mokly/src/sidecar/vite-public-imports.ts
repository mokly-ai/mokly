import fs from "node:fs";
import path from "node:path";

import type { Plugin, ViteDevServer } from "vite";

import { inside } from "./path-scope.js";
import type { ViteStylesheetSnapshot } from "./vite-css-transform.js";
import type { ViteSnapshot } from "./vite-invalidation.js";
import { candidateLocation } from "./vite-setup-input.js";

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

/** Vite lists the public files once, so its next lookup still selects the file. */
export function removedPublicFile(setup: {
  publicFiles: Set<string>;
  server: ViteDevServer;
  snapshot?: ViteSnapshot;
  stylesheets: ReadonlyMap<string, ViteStylesheetSnapshot>;
}): boolean {
  const { publicFiles, snapshot, stylesheets } = setup;
  const { publicDir } = setup.server.config;
  if (!publicDir) return false;
  const directory = candidateLocation(publicDir);
  for (const files of [
    snapshot?.files ?? [],
    ...[...stylesheets.values()].map(({ dependencies }) => dependencies),
  ])
    for (const [file, read] of files)
      if (read !== null && inside(directory, file)) publicFiles.add(file);
  return [...publicFiles].some((file) => !fs.existsSync(file));
}
