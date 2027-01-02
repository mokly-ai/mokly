import { existsSync, realpathSync, statSync } from "node:fs";
import path from "node:path";

import { folderAt, lookupPlace } from "./lookup-places.js";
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
  /** The linked folders on the way to these files, with their real paths. */
  readonly folders: ReadonlyMap<string, string>;
  /** The files and folders that are at these places. */
  readonly present: readonly string[];
}

/** The record of passed copies after an esbuild bundle, which shows no lookups. */
export interface BundleCopies {
  /** A time before the first lookup of the bundle. */
  readonly since: bigint;
  /** The state of each copy for a target, which the lookups share. */
  readonly states: Map<string, PackageCopy>;
  /** The size of the recorded places. */
  bytes: number;
}

/** A record of more bytes of places could take the reply past its limit. */
const PLACES_LIMIT = 8 * 1024 * 1024;

/**
 * The copies of the package `target` in the order of the search from `folders`,
 * with their state at this call. A package with one copy has no nearer copy, so
 * it gives none. After a bundle, the copies end at the one that supplied
 * `selected`, so nothing reads a copy that the search did not reach.
 */
export function packageCopies(
  paths: ModulePaths,
  folders: readonly string[],
  target: string,
  lookup: PathLookup,
  after?: { bundle: BundleCopies; selected: string },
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
  const searched: PackageCopy[] = [];
  try {
    for (const folder of copies.values()) {
      const key = JSON.stringify([folder, target]);
      const copy =
        after?.bundle.states.get(key) ??
        packageCopy(paths, folder, target, lookup);
      after?.bundle.states.set(key, copy);
      searched.push(copy);
      if (after && supplies(copy, after.selected)) break;
    }
    return searched;
  } catch {
    // The lookup itself gives the error of a copy that cannot be read.
    return [];
  }
}

function packageCopy(
  paths: ModulePaths,
  folder: string,
  target: string,
  lookup: PathLookup,
): PackageCopy {
  const absent: string[] = [];
  const present: string[] = [];
  const folders = new Map<string, string>();
  const root = lookupPlace(paths, folder)?.file;
  for (const file of missingImports(paths).copyPlaces(folder, target, lookup)) {
    const place = lookupPlace(paths, file);
    // No file takes the place of the package folder itself.
    const hidden =
      place?.missing === false && place.file !== root && folderAt(place.file);
    if (!place?.missing && !hidden) present.push(file);
    else if (place && vacant(place.file)) {
      absent.push(place.file);
      let at = path.dirname(file);
      while (at !== folder && lookupPlace(paths, at)?.missing !== false)
        at = path.dirname(at);
      const real = lookupPlace(paths, at)?.file;
      if (real && real !== at) folders.set(at, real);
    }
  }
  const real = realpathSync(folder);
  return { place: folder, folder: real, absent, folders, present };
}

/** A base can hold a file that the installation lacks. */
export function vacant(file: string): boolean {
  return !existsSync(file) || folderAt(file);
}

/** Whether `selected` is a file of a copy, which can be a link that leads out of it. */
function supplies({ present }: PackageCopy, selected: string): boolean {
  return present.some((file) => realPath(file) === selected);
}

/**
 * Record each place where a file can win the next lookup, in the copies that the
 * search passed before the one that supplied `selected`. After a bundle, a file
 * that came since its start counts as absent, because the lookup did not see it.
 */
export function recordPassedCopies(
  paths: ModulePaths,
  copies: readonly PackageCopy[],
  selected: string,
  bundle?: BundleCopies,
): void {
  let supplier = copies.findIndex((copy) => supplies(copy, selected));
  if (supplier < 0)
    supplier = copies.findIndex(({ folder }) => inside(folder, selected));
  for (const { place, absent, folders, present } of copies.slice(
    0,
    Math.max(supplier, 0),
  )) {
    for (const [link, real] of folders) paths.lookups.folder(link, real);
    if (!bundle) {
      for (const file of absent) paths.lookups.vacancy(file);
      for (const file of present) recordPassedFile(paths, file);
      continue;
    }
    const came = present
      .filter((file) => cameSince(file, place, bundle.since))
      .flatMap((file) => lookupPlace(paths, file)?.file ?? []);
    for (const file of [...absent, ...came]) {
      if (paths.lookups.vacancies.has(file)) continue;
      bundle.bytes += Buffer.byteLength(file);
      if (bundle.bytes > PLACES_LIMIT) return;
      paths.lookups.vacancy(file);
    }
  }
}

/**
 * Record a file that was there before the lookup, which gave a later one. The
 * last request can have missed it at the path to a link that came since, so the
 * record holds each path through the folders of the package.
 */
export function recordPassedFile(paths: ModulePaths, file: string): void {
  if (lookupPlace(paths, file)?.missing !== false) return;
  for (let at = file; path.basename(at) !== "node_modules";) {
    const above = path.dirname(at);
    if (above === at) return;
    at = above;
    const folder = lookupPlace(paths, at);
    if (folder && !folder.missing)
      paths.lookups.passed.add(path.join(folder.file, path.relative(at, file)));
  }
}

/**
 * Whether a file came to its place in a copy at or after `since`, also with a
 * folder of the copy that moved there. The manifest of the copy has its own
 * record, also when the whole copy came.
 */
export function cameSince(file: string, copy: string, since: bigint): boolean {
  if (path.basename(file) === "package.json") return false;
  try {
    if (!statSync(file).isFile()) return false;
    for (let at = file; at !== copy && inside(copy, at); at = path.dirname(at))
      if (statSync(at, { bigint: true }).ctimeNs >= since) return true;
  } catch {
    // The next check finds a file that cannot be read now.
  }
  return false;
}

export function realPath(file: string): string | undefined {
  try {
    return realpathSync(file);
  } catch {
    return undefined;
  }
}
