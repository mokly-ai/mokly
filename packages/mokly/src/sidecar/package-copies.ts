import { existsSync, realpathSync, statSync } from "node:fs";
import path from "node:path";

import { lookupPlace } from "./lookup-places.js";
import { missingImports } from "./missing-imports.js";
import type { PathLookup } from "./missing-imports.js";
import type { ModulePaths } from "./module-paths.js";
import { packageDirectories } from "./package-lookup.js";
import { inside } from "./path-scope.js";
import { namedPackage } from "./specifier.js";

/** One installed copy of a package on the search of a lookup. */
export interface PackageCopy {
  /** The folder of the copy on the search, which can be a link. */
  readonly place: string;
  /** The real folder of the copy. */
  readonly folder: string;
  /** The absent files of the copy that can each supply the import. */
  readonly absent: readonly string[];
  /** The files and folders that are at these places. */
  readonly present: readonly string[];
}

/**
 * The copies of the package `target` in the order of the search from `folders`,
 * with their state at this call. A package with one copy has no nearer copy, so
 * it gives none. Lookups that share `states` read each copy once for a target.
 */
export function packageCopies(
  paths: ModulePaths,
  folders: readonly string[],
  target: string,
  lookup: PathLookup,
  states = new Map<string, PackageCopy>(),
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
  try {
    return [...copies.values()].map((folder) => {
      const key = JSON.stringify([folder, target]);
      const known = states.get(key);
      if (known) return known;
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
      const state = {
        place: folder,
        folder: realpathSync(folder),
        absent,
        present,
      };
      states.set(key, state);
      return state;
    });
  } catch {
    // The lookup itself gives the error of a copy that cannot be read.
    return [];
  }
}

/**
 * Record each place where a file can win the next lookup, in the copies that the
 * search passed before the one that supplied `selected`. When the copies show the
 * state after the lookup, `since` is a time before it. A file that came after
 * that time counts as absent, because the lookup did not see it.
 */
export function recordPassedCopies(
  paths: ModulePaths,
  copies: readonly PackageCopy[],
  selected: string,
  since?: bigint,
): void {
  // A file of a copy can be a link that leads out of the copy.
  let supplier = copies.findIndex(({ present }) =>
    present.some((file) => realPath(file) === selected),
  );
  if (supplier < 0)
    supplier = copies.findIndex(({ folder }) => inside(folder, selected));
  for (const { place, absent, present } of copies.slice(
    0,
    Math.max(supplier, 0),
  )) {
    for (const file of absent) paths.lookups.vacancy(file);
    if (since === undefined) continue;
    for (const file of present) {
      if (!cameSince(file, place, since)) continue;
      const found = lookupPlace(paths, file);
      if (found) paths.lookups.vacancy(found.file);
    }
  }
}

/**
 * Whether a file came to its place in a copy at or after `since`, also with a
 * folder that moved there. The manifest of the copy has its own record.
 */
function cameSince(file: string, copy: string, since: bigint): boolean {
  if (path.basename(file) === "package.json") return false;
  try {
    if (!statSync(file).isFile()) return false;
    const top = path.dirname(copy);
    for (let at = file; inside(top, at); at = path.dirname(at))
      if (statSync(at, { bigint: true }).ctimeNs >= since) return true;
  } catch {
    // The next check finds a file that cannot be read now.
  }
  return false;
}

function realPath(file: string): string | undefined {
  try {
    return realpathSync(file);
  } catch {
    return undefined;
  }
}
