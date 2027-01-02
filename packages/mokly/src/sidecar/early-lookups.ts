import { realpathSync } from "node:fs";
import nodeModule, { createRequire, isBuiltin } from "node:module";
import { pathToFileURL } from "node:url";

import type { ModulePaths } from "./module-paths.js";
import { inside } from "./path-scope.js";
import type { Parent } from "./resolve-paths.js";
import { viteMissingImport } from "./vite-lookup-paths.js";
import { nodeFile } from "./vite-node-files.js";

/**
 * The function with which Node finds the file of a `require`. When a hook gives the source of an
 * imported CommonJS module, Node can look up its packages before it runs any resolve hook. On each
 * of the `bases` that run, such a lookup gets the answer of a `require.resolve`, which the hooks
 * of Mokly give, when Node finds nothing or a package in a folder above the base. Such a lookup
 * has just two arguments, as the one of `resolve-from` has.
 */
export function earlyLookups(
  bases: () => ModulePaths[],
): ((...args: unknown[]) => unknown) | undefined {
  const native: unknown = Reflect.get(nodeModule, "_resolveFilename");
  if (typeof native !== "function") return undefined;
  return (...args) => {
    const [request, parent] = args as [string, Parent];
    const importer = args.length === 2 && parent?.filename;
    const hooked = () => createRequire(importer as string).resolve(request);
    let found: unknown;
    try {
      found = Reflect.apply(native, nodeModule, args);
    } catch (error) {
      if (!importer || !viteMissingImport(error) || !bases().length)
        throw error;
      try {
        return hooked();
      } catch {
        // The error of Node names the request.
        throw error;
      }
    }
    if (!importer || typeof found !== "string" || isBuiltin(found))
      return found;
    const from = bases().filter((paths) => baseSource(paths, importer));
    if (!from.length) return found;
    const real = realFile(found);
    if (from.some(({ sourceRoot }) => inside(sourceRoot, real))) return found;
    try {
      return hooked();
    } catch {
      // A load of the file has its own check.
      return found;
    }
  };
}

/** The real path of a file without the query of `tsx`, or the name itself without a file. */
export function realFile(name: string): string {
  const file = nodeFile(pathToFileURL(name).href) ?? name;
  try {
    return realpathSync.native(file);
  } catch {
    return file;
  }
}

/** Whether a base has this file as one of its own sources. */
export function baseSource(paths: ModulePaths, file: string): boolean {
  return inside(paths.sourceRoot, file) && paths.repositoryOwned(file);
}
