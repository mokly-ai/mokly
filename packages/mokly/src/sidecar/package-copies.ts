import { existsSync, realpathSync, statSync } from "node:fs";
import path from "node:path";

import { folderAt, lookupPlace } from "./lookup-places.js";
import { mappedFiles } from "./mapped-selection.js";
import { missingImports } from "./missing-imports.js";
import type { PathLookup } from "./missing-imports.js";
import type { ModulePaths } from "./module-paths.js";
import { packageDirectories } from "./package-lookup.js";
import { inside } from "./path-scope.js";
import { namedPackage, packageName } from "./specifier.js";

/** One installed copy of a package on the search of a lookup. */
export interface PackageCopy {
  /** The folder of the copy on the search, which can be a link. */
  readonly place: string;
  /** The real folder of the copy. */
  readonly folder: string;
  /** The absent files of the copy that can each supply the import. */
  readonly absent: readonly string[];
  /** As `absent`, where a folder has the place of the file. */
  readonly hidden: readonly string[];
  /** Whether the package is one file beside the folders, such as `ui.js`. */
  readonly oneFile?: boolean;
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

/** How a lookup searches the copies. A Vite stylesheet can take a package that is one file. */
type CopyLookup = PathLookup & { readonly oneFile?: boolean };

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
  lookup: CopyLookup,
  after?: { bundle: BundleCopies; selected: string },
): readonly PackageCopy[] {
  const name = namedPackage(target);
  if (!name) return [];
  const copies = new Map<string, string>();
  const places = [...packageDirectories(paths, name, ...folders)];
  for (const folder of places) {
    const place = lookupPlace(paths, folder);
    if (place && !place.missing && !copies.has(place.file))
      copies.set(place.file, folder);
  }
  const asked = after
    ? ![...copies.keys()].some((copy) => inside(copy, after.selected))
    : lookup.oneFile;
  const file = asked
    ? oneFilePackage(places, target, lookup, after?.selected)
    : undefined;
  if (copies.size < (file ? 1 : 2)) return [];
  const searched: PackageCopy[] = [];
  const reached = (folder: string) =>
    file && places.indexOf(folder) >= places.indexOf(file.place);
  try {
    for (const folder of copies.values()) {
      if (file && reached(folder) && !searched.includes(file)) {
        searched.push(file);
        if (after) return searched;
      }
      const key = JSON.stringify([folder, target]);
      const copy =
        after?.bundle.states.get(key) ??
        packageCopy(paths, folder, target, lookup);
      after?.bundle.states.set(key, copy);
      searched.push(copy);
      if (after && supplies(copy, after.selected)) return searched;
    }
    return file && !searched.includes(file) ? [...searched, file] : searched;
  } catch {
    // The lookup itself gives the error of a copy that cannot be read.
    return [];
  }
}

/** The package of `target` that is one file, and that file is `selected` when a lookup gave it. */
function oneFilePackage(
  places: readonly string[],
  target: string,
  { resolveExtensions }: PathLookup,
  selected?: string,
): PackageCopy | undefined {
  if (packageName(target) !== target) return;
  for (const place of places)
    for (const file of mappedFiles(place, resolveExtensions)) {
      const real = folderAt(file) ? undefined : realPath(file);
      if (real && real === (selected ?? real))
        return {
          place,
          folder: real,
          absent: [],
          hidden: [],
          oneFile: true,
          folders: new Map(),
          present: [file],
        };
    }
  return;
}

/** A place in a package copy where a lookup needs a file. */
interface CopyPlace {
  /** The mapped real path of the place. */
  readonly file: string;
  /** A folder can hide the place. A base can hold a file that the installation lacks. */
  readonly state: "absent" | "hidden" | "installed" | "present";
}

/** What is at `file`. No file takes the place of a folder that holds `kept`. */
export function copyPlace(
  paths: ModulePaths,
  file: string,
  kept: string,
): CopyPlace | undefined {
  const place = lookupPlace(paths, file);
  if (!place) return;
  const state = place.missing
    ? existsSync(place.file)
      ? "installed"
      : "absent"
    : folderAt(place.file) && !inside(place.file, kept)
      ? "hidden"
      : "present";
  // A file can also take the place of a link that leads to the folder.
  const above = state === "hidden" && lookupPlace(paths, path.dirname(file));
  return {
    file: above ? path.join(above.file, path.basename(file)) : place.file,
    state,
  };
}

function packageCopy(
  paths: ModulePaths,
  folder: string,
  target: string,
  lookup: PathLookup,
): PackageCopy {
  const absent: string[] = [];
  const hidden: string[] = [];
  const present: string[] = [];
  const folders = new Map<string, string>();
  const real = realpathSync(folder);
  const kept = lookupPlace(paths, folder)?.file ?? real;
  for (const file of missingImports(paths).copyPlaces(folder, target, lookup)) {
    const place = copyPlace(paths, file, kept);
    if (!place || place.state === "present") present.push(file);
    else if (place.state !== "installed") {
      (place.state === "hidden" ? hidden : absent).push(place.file);
      let at = path.dirname(file);
      while (at !== folder && lookupPlace(paths, at)?.missing !== false)
        at = path.dirname(at);
      const real = lookupPlace(paths, at)?.file;
      if (real && real !== at) folders.set(at, real);
    }
  }
  return { place: folder, folder: real, absent, hidden, folders, present };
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
  const limited = copies[supplier]?.oneFile;
  for (const { place, absent, hidden, folders, present } of copies.slice(
    0,
    Math.max(supplier, 0),
  )) {
    for (const [link, real] of folders) paths.lookups.folder(link, real);
    if (!bundle) {
      for (const file of absent)
        if (limited) paths.lookups.limit(file);
        else paths.lookups.vacancy(file);
      for (const file of hidden) paths.lookups.limit(file);
      for (const file of present) recordPassedFile(paths, file);
      continue;
    }
    const came = present
      .filter((file) => cameSince(file, place, bundle.since))
      .flatMap((file) => lookupPlace(paths, file)?.file ?? []);
    const { vacancies, limited: places } = paths.lookups;
    for (const [files, record] of [
      [[...absent, ...came], limited ? places : vacancies],
      [hidden, places],
    ] as const)
      for (const file of files) {
        if (record.has(file)) continue;
        bundle.bytes += Buffer.byteLength(file);
        if (bundle.bytes > PLACES_LIMIT) return;
        if (record === places) paths.lookups.limit(file);
        else paths.lookups.vacancy(file);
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
