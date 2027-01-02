import { realpathSync } from "node:fs";
import nodeModule, { createRequire, isBuiltin } from "node:module";
import path from "node:path";
import { pathToFileURL } from "node:url";

import type { ModulePaths } from "./module-paths.js";
import { inside } from "./path-scope.js";
import type { Parent, ResolveOptions } from "./resolve-paths.js";
import { refusedImport, viteMissingImport } from "./vite-lookup-paths.js";
import { nodeFile } from "./vite-node-files.js";

/** The arguments of the function with which Node finds the file of a `require`. */
export type FilenameArguments = [
  request: string,
  parent?: Parent,
  isMain?: boolean,
  options?: ResolveOptions,
];

/**
 * The function with which Node finds the file of a `require`. When a hook gives the source of an
 * imported CommonJS module, Node can look up its packages before it runs any resolve hook, and a
 * native addon without one. On each of the `bases` that run, such a lookup gets the answer of a
 * `require.resolve`, which the hooks of Mokly give, when Node finds nothing, or when a folder above
 * the base decides for a file of the base. The first lookup has just two arguments, as the one of
 * `resolve-from` has.
 */
export function earlyLookups(
  bases: () => ModulePaths[],
): ((...args: unknown[]) => unknown) | undefined {
  const native: unknown = Reflect.get(nodeModule, "_resolveFilename");
  if (typeof native !== "function") return undefined;
  /** The lookups that the hooks answer now. A hook of the project can ask for the same again. */
  const asked = new Set<string>();
  return (...args) => {
    const [request, parent, , options] = args as FilenameArguments;
    const importer = parent?.filename;
    const key = `${importer}\0${request}`;
    if (!importer || options?.paths || asked.has(key))
      return Reflect.apply(native, nodeModule, args);
    const hooked = () => {
      asked.add(key);
      try {
        return createRequire(importer).resolve(request);
      } finally {
        asked.delete(key);
      }
    };
    const own = () =>
      inheritedPaths(parent)
        ? bases().filter(({ sourceRoot }) => inside(sourceRoot, importer))
        : [];
    let found: unknown;
    try {
      found = Reflect.apply(native, nodeModule, args);
    } catch (error) {
      const early =
        args.length === 2 &&
        (viteMissingImport(error) ? bases() : refusedImport(error) ? own() : [])
          .length > 0;
      if (!early) throw error;
      try {
        return hooked();
      } catch {
        // The error of Node names the request.
        throw error;
      }
    }
    if (typeof found !== "string" || isBuiltin(found)) return found;
    const from = own();
    if (!from.length) return found;
    const real = realFile(found);
    if (from.some((paths) => selected(paths, real))) return found;
    try {
      return hooked();
    } catch {
      // A load of the file has its own check.
      return found;
    }
  };
}

/** Whether a file is one of the base or of its installation, and not one of a folder above. */
function selected(paths: ModulePaths, file: string): boolean {
  return (
    inside(paths.sourceRoot, file) ||
    paths.dependencyDirectory(file) !== undefined
  );
}

/** Whether a lookup uses the folders of its importer, and not other ones of the caller. */
function inheritedPaths({ filename, paths }: NonNullable<Parent>): boolean {
  const list: unknown = Reflect.get(nodeModule, "_nodeModulePaths");
  if (!paths || typeof list !== "function") return true;
  const inherited = Reflect.apply(list, nodeModule, [
    path.dirname(filename!),
  ]) as string[];
  return inherited.join("\0") === paths.join("\0");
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
