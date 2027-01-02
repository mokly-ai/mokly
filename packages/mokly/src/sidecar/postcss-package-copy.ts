import { existsSync } from "node:fs";
import nodeModule from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

import type { ModulePaths } from "./module-paths.js";
import { nearestPackage } from "./package-lookup.js";
import type { PackageLocation } from "./package-lookup.js";
import { PhysicalInputs } from "./physical-inputs.js";
import { sideFile } from "./postcss-import-address.js";
import { viteConfigSpecifier } from "./vite-config-specifier.js";

/** The file that Node gives for `import(name)` in Mokly itself. */
export function moklyCopy(name: string): string | undefined {
  try {
    const url = import.meta.resolve(
      // `observeModulePaths` does not record such a lookup as a load.
      typeof nodeModule.registerHooks === "function"
        ? viteConfigSpecifier(name, import.meta.url, true)
        : name,
    );
    const file = url.startsWith("file:") ? fileURLToPath(url) : undefined;
    return file && existsSync(file) ? file : undefined;
  } catch {
    return undefined;
  }
}

/** Whether a file is one of the working tree that the side of `sources` must not read. */
export function otherSide(sources: ModulePaths, file: string): boolean {
  return sideFile(sources, file) !== file;
}

/** Whether two files belong to one copy of a package, also through different export conditions. */
export function samePackage(one: string, other: string): boolean {
  if (one === other) return true;
  const folder = packageFolder(one);
  return folder !== undefined && folder === packageFolder(other);
}

function packageFolder(file: string): string | undefined {
  return ownerPackage(new PhysicalInputs(), path.dirname(file))?.directory;
}

/** The nearest package with a name. A `dist` folder can have a manifest without a name. */
export function ownerPackage(
  inputs: PhysicalInputs,
  directory: string,
): PackageLocation | undefined {
  let own = nearestPackage(inputs, directory);
  while (own && typeof own.manifest.values("name")[0] !== "string")
    own = nearestPackage(inputs, path.dirname(own.directory));
  return own;
}
