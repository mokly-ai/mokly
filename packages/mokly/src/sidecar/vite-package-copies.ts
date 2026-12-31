import { realpathSync } from "node:fs";

import { lookupPlace } from "./lookup-places.js";
import { missingImports } from "./missing-imports.js";
import type { ModulePaths } from "./module-paths.js";
import { packageDirectories } from "./package-lookup.js";
import { inside } from "./path-scope.js";
import { bareSpecifier, namedPackage } from "./specifier.js";
import { listVitePath, recordVitePath } from "./vite-lookup-paths.js";
import type { VitePathOptions } from "./vite-missing-paths.js";
import type { ViteLookup } from "./vite-resolution.js";
import { recordVitePackage } from "./vite-search-plan.js";
import type { ViteSearchPlan } from "./vite-search-plan.js";

/** One installed copy of a package on the search of a lookup. */
interface PackageCopy {
  /** The real folder of the copy. */
  readonly folder: string;
  /** The absent files of the copy that can each supply the import. */
  readonly places: readonly string[];
}

/**
 * The copies of the package `target` in the order of the search, with the state
 * before the lookup. A package with one copy has no nearer copy, so it gives
 * none.
 */
export function vitePackageCopies(
  paths: ModulePaths,
  { folders }: ViteSearchPlan,
  target: string,
  { extensions = [], mainFields = [], tryPrefix }: VitePathOptions,
): readonly PackageCopy[] {
  const name = namedPackage(target);
  if (!name) return [];
  const copies = new Map<string, string>();
  for (const folder of packageDirectories(paths, name, ...folders)) {
    const place = lookupPlace(paths, folder);
    if (place && !place.missing && !copies.has(place.file))
      copies.set(place.file, folder);
  }
  if (copies.size < 2) return [];
  const lookup = {
    mainFields,
    resolveExtensions: extensions,
    ...(tryPrefix && { prefix: tryPrefix }),
  };
  try {
    return [...copies.values()].map((folder, index) => ({
      folder: realpathSync(folder),
      places:
        index === copies.size - 1
          ? []
          : missingImports(paths)
              .copyPlaces(folder, target, lookup)
              .flatMap((file) => {
                const place = lookupPlace(paths, file);
                return place?.missing ? [place.file] : [];
              }),
    }));
  } catch {
    // The lookup itself gives the error of a copy that cannot be read.
    return [];
  }
}

/**
 * Record each place where a file can win the next lookup, in the copies that the
 * search passed before the one that supplied `selected`.
 */
export function recordPassedCopies(
  paths: ModulePaths,
  copies: readonly PackageCopy[],
  selected: string,
): void {
  const supplier = copies.findIndex(({ folder }) => inside(folder, selected));
  for (const { places } of copies.slice(0, Math.max(supplier, 0)))
    for (const place of places) paths.lookups.vacancy(place);
}

/** The state before a lookup of a module import that decides its inputs. */
interface ImportState {
  readonly local: string | undefined;
  readonly copies: readonly PackageCopy[];
}

export async function viteImportState(
  lookup: ViteLookup,
  plan: ViteSearchPlan,
  target: string,
  options: VitePathOptions,
): Promise<ImportState> {
  return {
    local: await listVitePath(lookup, target, plan.from),
    copies: vitePackageCopies(lookup.paths, plan, target, options),
  };
}

/** Record where a new file can win the next lookup of a module import. */
export async function recordViteImport(
  lookup: ViteLookup,
  plan: ViteSearchPlan,
  target: string,
  selected: string,
  { local, copies }: ImportState,
): Promise<void> {
  if (!bareSpecifier(target)) {
    await recordVitePath(lookup, local, selected);
    return;
  }
  recordVitePackage(lookup.paths, plan, target, selected);
  recordPassedCopies(lookup.paths, copies, selected);
}
