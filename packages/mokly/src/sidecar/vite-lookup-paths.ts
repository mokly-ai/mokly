import fs from "node:fs/promises";
import path from "node:path";

import { missingFile } from "./file-digests.js";
import { OutsideRootsError } from "./module-path-errors.js";
import type { ModulePaths } from "./module-paths.js";
import { importerDirectory } from "./package-directory.js";
import { inside } from "./path-scope.js";
import { bareSpecifier, packageName } from "./specifier.js";
import { viteFile } from "./vite-urls.js";

/**
 * The importers of one lookup, in order: the importer, its mapped
 * installation path, then the manifest path of the package in each package
 * root.
 */
export interface ViteLookupImporters {
  readonly importers: readonly string[];
  /**
   * Where a result of the first importer counts. On a side whose selected
   * installation is not its source root, when other importers follow it, a
   * repository importer keeps only a result inside the source root. An
   * installed importer there keeps the result of its own `node_modules`
   * chain, as Node does, but only inside the allowed roots. On every other
   * lookup, each result counts.
   */
  readonly first: "anywhere" | "sourceRoot" | "allowedRoots";
}

/** One order serves Vite resolution and the config's synchronous Node imports. */
export function viteLookupImporters(
  paths: ModulePaths,
  directory: string,
  source: string,
  importer?: string,
): ViteLookupImporters {
  const file = viteLookupImporter(directory, importer);
  if (!bareSpecifier(source) || source.includes("\0"))
    return { importers: [file], first: "anywhere" };
  const selected = importerDirectory(paths, source, path.dirname(file));
  const candidates = [file, path.join(selected, path.basename(file))];
  for (const root of paths.dependencyRoots) {
    const pkg = path.join(root, packageName(source));
    paths.lookupDirectories.add(root);
    paths.lookupDirectories.add(pkg);
    paths.lookupFiles.add(path.join(pkg, "package.json"));
    candidates.push(path.join(pkg, "package.json"));
  }
  const importers = [...new Set(candidates)];
  if (
    importers.length === 1 ||
    paths.dependencyRoot === undefined ||
    paths.dependencyRoot === paths.sourceRoot
  )
    return { importers, first: "anywhere" };
  return {
    importers,
    first: paths.repositoryOwned(file) ? "sourceRoot" : "allowedRoots",
  };
}

/**
 * Whether a lookup keeps the result of the importer at `index`. A result that
 * it does not keep counts as not found, so the lookup goes on to the next
 * importer and then the package roots. `real` gives the real path of the
 * result.
 */
export function viteKeepsResult(
  paths: ModulePaths,
  lookup: ViteLookupImporters,
  index: number,
  real: () => string,
): boolean {
  if (index > 0 || lookup.first === "anywhere") return true;
  return lookup.first === "sourceRoot"
    ? inside(paths.sourceRoot, real())
    : withinRoots(paths, real());
}

/**
 * Whether the boundary check of `ModulePaths.location` accepts a real path:
 * inside the source root, the repository mapping, or a selected dependency
 * root.
 */
function withinRoots(paths: ModulePaths, real: string): boolean {
  try {
    paths.location(real);
    return true;
  } catch (error) {
    if (error instanceof OutsideRootsError) return false;
    throw error;
  }
}

export function viteLookupImporter(
  directory: string,
  importer?: string,
): string {
  return viteFile(importer ?? "") ?? path.join(directory, "package.json");
}

export function viteMissingImport(error: unknown): boolean {
  return (
    !!error &&
    typeof error === "object" &&
    "code" in error &&
    ["MODULE_NOT_FOUND", "ERR_MODULE_NOT_FOUND"].includes(String(error.code))
  );
}

export async function viteExistingImporter(
  file: string,
): Promise<string | undefined> {
  try {
    if ((await fs.stat(file)).isFile()) return file;
  } catch (error) {
    if (!missingFile(error)) throw error;
  }
  let directory = path.dirname(file);
  for (;;) {
    try {
      const entries = await fs.readdir(directory, { withFileTypes: true });
      const selected = entries
        .filter((entry) => entry.isFile())
        .sort((a, b) => a.name.localeCompare(b.name));
      const anchor =
        selected.find((entry) => entry.name === "package.json") ?? selected[0];
      if (anchor) return path.join(directory, anchor.name);
    } catch (error) {
      if (!missingFile(error)) throw error;
    }
    const parent = path.dirname(directory);
    if (parent === directory) return;
    directory = parent;
  }
}
