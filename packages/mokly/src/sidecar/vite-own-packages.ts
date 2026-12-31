import { realpathSync } from "node:fs";
import path from "node:path";

import type { ModulePaths } from "./module-paths.js";
import { importerDirectory } from "./package-directory.js";
import { ancestorNodeModules, nearestPackage } from "./package-lookup.js";
import type { PackageLocation } from "./package-lookup.js";
import { inside } from "./path-scope.js";
import { PhysicalInputs } from "./physical-inputs.js";
import { withinRoots } from "./vite-lookup-paths.js";

interface PackageSearch {
  /** The Vite root of the side that compiles. */
  readonly root: string;
  /** The same folder in the selected installation. */
  readonly installed: string;
  /** The folder of the importer. */
  readonly folder: string;
}

/**
 * Whether the file `real` is in the package `name` that also holds the importer,
 * and the search from the Vite root finds only installed packages that are not
 * this one. Vite looks for a package in itself only when the search starts
 * inside it. A link can lead to the package, and an installed copy with its
 * version can hold its files, so the importer then keeps its own file. It also
 * does so when the working tree has moved the package, because nothing then
 * shows whether an installed copy comes from it.
 */
export function besideOwnPackage(
  paths: ModulePaths,
  name: string,
  { root, installed, folder }: PackageSearch,
  real: string,
): boolean {
  const own = packageAround(folder);
  if (
    own?.manifest.first("name") !== name ||
    !inside(own.directory, real) ||
    packageAround(root)?.manifest.first("name") === name
  )
    return false;
  const place = importerDirectory(paths, name, own.directory);
  const working = packageAt(place);
  if (working?.manifest.first("name") !== name) return false;
  const held = [own, working].map(identity);
  let other = false;
  for (const modules of ancestorNodeModules(installed)) {
    const copy = packageAt(path.join(modules, name));
    if (!copy || !withinRoots(paths, copy.directory)) continue;
    const linked = paths.dependencyDirectory(copy.directory) === undefined;
    if (linked || held.includes(identity(copy))) return false;
    other = true;
  }
  return other;
}

/** The package that holds a folder, by its real path. */
function packageAround(folder: string): PackageLocation | undefined {
  try {
    const real = realpathSync(folder);
    return nearestPackage(new PhysicalInputs(), real, false, false, true);
  } catch {
    // A folder that cannot be read holds no package that the search could take.
    return undefined;
  }
}

/** The package whose manifest is in a folder, by its real path. */
function packageAt(folder: string): PackageLocation | undefined {
  const found = packageAround(folder);
  return found && found.directory === realpathSync(folder) ? found : undefined;
}

function identity({ manifest }: PackageLocation): string {
  return JSON.stringify([manifest.first("name"), manifest.first("version")]);
}
