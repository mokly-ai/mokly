import { pathToFileURL } from "node:url";

import type { OnResolveArgs, OnResolveResult } from "esbuild";

import { context } from "./vite-config-context.js";
import { withViteConfigResolution } from "./vite-config-resolution.js";
import { viteConfigSpecifier } from "./vite-config-specifier.js";
import { pathImport } from "./vite-import-probes.js";
import type { ViteLookup } from "./vite-resolution.js";

/**
 * Leave a name that no lookup of the bundle finds to the hooks of the project. A config can register
 * a hook while it runs, so Node decides about a request that runs later. Node links the static
 * imports of an ES module before its code runs, so only an earlier hook can answer one of them.
 */
export function hookImport(
  { path: name, importer, kind }: OnResolveArgs,
  format: "esm" | "cjs",
  lookup: ViteLookup,
): OnResolveResult | undefined {
  if (pathImport(name)) return;
  const authored = viteConfigSpecifier(name, pathToFileURL(importer).href);
  if (kind === "dynamic-import") return { path: authored, external: true };
  if (format === "cjs" || kind !== "import-statement")
    return { path: name, external: true };
  try {
    // The callbacks of esbuild do not run in the context of the setup.
    withViteConfigResolution(lookup, () =>
      context(importer, format).resolve(name),
    );
  } catch {
    return;
  }
  return { path: authored, external: true };
}

const literalImport =
  /\bimport\((?=["'`]vite-module-runner:import-meta-resolve\/)/g;

/**
 * Run each `import()` of a name that `hookImport` left through the `context` of the config. An
 * `import()` of the bundle itself asks Node directly, and a newer hook then gets the name of Mokly.
 */
export function hookedImports(code: string, context: string): string {
  const run = "__moklyViteImport";
  const hooked = code.replace(literalImport, `${run}(`);
  if (hooked === code) return code;
  // The source map of the bundle knows the lines.
  return hooked.replace(
    /^(?:"use strict";)?/,
    (start) => `${start}const ${run} = ${context}.import; `,
  );
}
