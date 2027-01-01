import path from "node:path";

import { rewrittenFiles } from "./mapped-selection.js";
import type { LookupOrder } from "./missing-imports.js";
import type { VitePathOptions } from "./vite-missing-paths.js";

/**
 * Each path that Vite tries for one package target, in its order. Vite never
 * looks for a file beside the folder of a package. It also adds an extension to
 * the target of an export, and looks in its folder.
 */
export function viteFileOrder({
  extensions = [],
  mainFields = [],
  tryIndex = true,
  tryPrefix,
}: VitePathOptions): LookupOrder {
  function* beside(base: string) {
    yield base;
    yield* rewrittenFiles(base);
    for (const extension of extensions) yield base + extension;
  }
  function* indexes(folder: string) {
    if (!tryIndex) return;
    for (const start of new Set(["", tryPrefix ?? ""]))
      for (const extension of extensions)
        yield path.join(folder, `${start}index${extension}`);
  }
  return function* ({ base, root, folder }, manifest) {
    function* inside() {
      const values = manifest();
      for (const field of new Set([...mainFields, "main"])) {
        const main = values?.first(field);
        if (typeof main !== "string" || !main) continue;
        yield* beside(path.join(base, main));
        yield* indexes(path.join(base, main));
      }
      yield* indexes(base);
    }
    if (folder) yield* inside();
    if (!root) yield* beside(base);
    if (!folder) yield* inside();
    if (!tryPrefix) return;
    const prefixed = path.join(
      path.dirname(base),
      tryPrefix + path.basename(base),
    );
    yield prefixed;
    for (const extension of extensions) yield prefixed + extension;
  };
}
