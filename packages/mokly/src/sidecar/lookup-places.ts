import fs from "node:fs";
import path from "node:path";

import { missingFile } from "./file-digests.js";
import type { ModulePaths } from "./module-paths.js";
import type { CanonicalCandidate } from "./resolution-inputs.js";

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
 * another file. Return whether a file is there. A place that a request cannot
 * read or report is no input and fails nothing.
 */
export function recordLookupPlace(paths: ModulePaths, file: string): boolean {
  const place = lookupPlace(paths, file);
  if (!place) return false;
  if (place.missing) {
    paths.lookups.vacancy(place.file);
    return false;
  }
  if (!paths.lookups.files.has(file) && !readable(place.file)) return false;
  paths.lookups.file(file);
  return true;
}

function readable(file: string): boolean {
  try {
    fs.accessSync(file, fs.constants.R_OK);
    return fs.statSync(file).isFile();
  } catch {
    return false;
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
