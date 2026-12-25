import fs from "node:fs";
import path from "node:path";

import { missingFile } from "./file-digests.js";
import type { ModulePaths } from "./module-paths.js";
import type { CanonicalCandidate } from "./resolution-inputs.js";
import type { DirectoryListing } from "./resolution-lookups.js";

type Places = Map<string, CanonicalCandidate | undefined>;

const requests = new WeakMap<ModulePaths, Places>();

/** The mapped real path of a place, or nothing when a request cannot report it. */
export function lookupPlace(
  paths: ModulePaths,
  file: string,
): CanonicalCandidate | undefined {
  let places = requests.get(paths);
  if (!places) requests.set(paths, (places = new Map()));
  try {
    const found = canonical(places, file);
    return found && { ...found, file: paths.location(found.file).file };
  } catch {
    return undefined;
  }
}

/**
 * Record a place where a file wins the next lookup, although this lookup chose
 * another file. Return the real path of the file that is there. A folder is no
 * file, so its place is absent. A place that a request cannot read or report is
 * no input and fails nothing.
 */
export function recordLookupPlace(
  paths: ModulePaths,
  file: string,
): string | undefined {
  const place = lookupPlace(paths, file);
  if (!place) return;
  if (!place.missing && !paths.lookups.files.has(file))
    try {
      const stat = fs.statSync(place.file);
      if (stat.isDirectory()) place.missing = true;
      else if (stat.isFile()) fs.accessSync(place.file, fs.constants.R_OK);
      else return;
    } catch {
      return;
    }
  if (!place.missing) {
    paths.lookups.file(file);
    return place.file;
  }
  paths.lookups.vacancy(place.file);
}

/** Record a directory where a new file can win, with its entries at the lookup. */
export function recordLookupDirectory(
  paths: ModulePaths,
  directory: string,
): void {
  paths.lookups.directory(directory);
  const { listings } = paths.lookups;
  const file = lookupPlace(paths, directory)?.file;
  if (file === undefined || listings.has(file)) return;
  const entries = listing(file);
  if (entries) listings.set(file, entries);
}

function listing(directory: string): DirectoryListing | undefined {
  try {
    return new Map(
      fs
        .readdirSync(directory, { withFileTypes: true })
        .map((entry) => [entry.name, entry.isDirectory()]),
    );
  } catch (error) {
    return missingFile(error) ? new Map() : undefined;
  }
}

/** One request reads each folder one time, and nothing below an absent folder. */
function canonical(
  places: Places,
  file: string,
): CanonicalCandidate | undefined {
  if (places.has(file)) return places.get(file);
  const parent = path.dirname(file);
  const folder = parent === file ? undefined : canonical(places, parent);
  const below = folder && {
    file: path.join(folder.file, path.basename(file)),
    missing: true,
  };
  let found: CanonicalCandidate | undefined;
  if (parent === file) found = { file, missing: false };
  else if (folder?.missing) found = below;
  else if (folder)
    try {
      found = { file: fs.realpathSync.native(file), missing: false };
    } catch (error) {
      if (missingFile(error)) found = below;
    }
  places.set(file, found);
  return found;
}
