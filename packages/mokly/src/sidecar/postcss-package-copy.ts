import { isBuiltin } from "node:module";

import type { ModulePaths } from "./module-paths.js";
import { importAddress } from "./postcss-import-address.js";
import { namedPackage } from "./specifier.js";

/**
 * Whether `import(name)` in `file` asks for a package that is not the copy of Mokly. Node starts at
 * Mokly for a module that runs without a bundle, so a package that both find keeps its one instance.
 * `postcss` is always the copy that processes the stylesheet.
 */
export function ownPackage(
  sources: ModulePaths,
  name: string,
  file: string,
): boolean {
  const request = namedPackage(name);
  if (!request || request === "postcss" || isBuiltin(name)) return false;
  const aliased = Object.keys(sources.settings.aliases).some(
    (alias) => name === alias || name.startsWith(alias + "/"),
  );
  if (aliased) return true;
  try {
    return importAddress(sources, name, file) !== import.meta.resolve(name);
  } catch {
    return true;
  }
}
