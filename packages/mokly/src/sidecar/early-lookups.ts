import nodeModule, { createRequire } from "node:module";

import type { Parent } from "./resolve-paths.js";
import { viteMissingImport } from "./vite-lookup-paths.js";

/**
 * The function with which Node finds the file of a `require`. When a hook gives the source of an
 * imported CommonJS module, Node can look up its packages before it runs any resolve hook. Where
 * `base` tells that a base runs, such a lookup then gets the answer of a `require.resolve`, which
 * the hooks of Mokly give. Such a lookup has just two arguments, as the one of `resolve-from` has.
 */
export function earlyLookups(
  base: () => boolean,
): ((...args: unknown[]) => unknown) | undefined {
  const native: unknown = Reflect.get(nodeModule, "_resolveFilename");
  if (typeof native !== "function") return undefined;
  return (...args) => {
    try {
      return Reflect.apply(native, nodeModule, args);
    } catch (error) {
      const [request, parent] = args as [string, Parent];
      if (args.length !== 2 || !parent?.filename) throw error;
      if (!viteMissingImport(error) || !base()) throw error;
      try {
        return createRequire(parent.filename).resolve(request);
      } catch {
        // The error of Node names the request.
        throw error;
      }
    }
  };
}
