import { pathToFileURL } from "node:url";

import { parse } from "@babel/parser";
import traverseModule from "@babel/traverse";
import type { OnResolveArgs, OnResolveResult } from "esbuild";

import { context } from "./vite-config-context.js";
import { withViteConfigResolution } from "./vite-config-resolution.js";
import { namespace, viteConfigSpecifier } from "./vite-config-specifier.js";
import { pathImport } from "./vite-import-probes.js";
import type { ViteLookup } from "./vite-resolution.js";

const traverse = traverseModule.default;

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

/**
 * Run each `import()` of a name that `hookImport` left through the `context` of the config. An
 * `import()` of the bundle itself asks Node directly, and a newer hook then gets the name of Mokly.
 */
export function hookedImports(
  code: string,
  format: "esm" | "cjs",
  context: string,
): string {
  if (!code.includes(`${namespace}[`)) return code;
  let run = "__moklyViteImport";
  while (code.includes(run)) run += "_";
  const starts: number[] = [];
  const program = parse(code, {
    sourceType: format === "esm" ? "module" : "script",
    createImportExpressions: true,
    allowReturnOutsideFunction: true,
  });
  traverse(program, {
    ImportExpression({ node: { source, start } }) {
      if (source.type === "StringLiteral" && source.value.startsWith(namespace))
        starts.push(start!);
    },
  });
  for (const start of starts.reverse())
    code = code.slice(0, start) + run + code.slice(start + "import".length);
  // The source map of the bundle knows the lines.
  return starts.length
    ? code.replace(
        /^(?:"use strict";)?/,
        (directive) => `${directive}const ${run} = ${context}.import; `,
      )
    : code;
}
