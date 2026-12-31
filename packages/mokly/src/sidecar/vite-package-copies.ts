import { existsSync, realpathSync } from "node:fs";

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
  readonly absent: readonly string[];
  /** The files and folders that are at these places. */
  readonly present: readonly string[];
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
    return [...copies.values()].map((folder) => {
      const absent: string[] = [];
      const present: string[] = [];
      for (const file of missingImports(paths).copyPlaces(
        folder,
        target,
        lookup,
      )) {
        const place = lookupPlace(paths, file);
        if (!place?.missing) present.push(file);
        // A base can hold a file that the installation lacks.
        else if (!existsSync(place.file)) absent.push(place.file);
      }
      return { folder: realpathSync(folder), absent, present };
    });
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
  let supplier = copies.findIndex(({ folder }) => inside(folder, selected));
  // A file of a copy can be a link that leads out of the copy.
  if (supplier < 0)
    supplier = copies.findIndex(({ present }) =>
      present.some((file) => realPath(file) === selected),
    );
  for (const { absent } of copies.slice(0, Math.max(supplier, 0)))
    for (const place of absent) paths.lookups.vacancy(place);
}

function realPath(file: string): string | undefined {
  try {
    return realpathSync(file);
  } catch {
    return undefined;
  }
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
