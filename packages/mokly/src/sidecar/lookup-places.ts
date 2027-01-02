import fs from "node:fs";
import path from "node:path";

import { missingFile } from "./file-digests.js";
import type { ModulePaths } from "./module-paths.js";
import type { CanonicalCandidate } from "./resolution-inputs.js";
import type { DirectoryEntries } from "./resolution-lookups.js";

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

/** Whether a folder is at `file`, where a lookup needs a file. So the file is absent. */
export function folderAt(file: string): boolean {
  try {
    const stat = fs.statSync(file, { throwIfNoEntry: false });
    return stat?.isDirectory() === true;
  } catch {
    return false;
  }
}

/**
 * Record a place where a file wins the next lookup, although this lookup chose
 * another file. Return the real path of the file that is there. A place that a
 * request cannot read or report is no input and fails nothing.
 */
export function recordLookupPlace(
  paths: ModulePaths,
  file: string,
): string | undefined {
  const place = lookupPlace(paths, file);
  if (!place) return;
  if (place.missing || folderAt(place.file)) {
    paths.lookups.vacancy(place.file);
    return;
  }
  if (!paths.lookups.files.has(file) && !readableFile(place.file)) return;
  paths.lookups.file(file);
  return place.file;
}

function readableFile(file: string): boolean {
  try {
    fs.accessSync(file, fs.constants.R_OK);
    return fs.statSync(file).isFile();
  } catch {
    return false;
  }
}

/** Record a directory where a new file can win the next lookup. */
export function recordLookupDirectory(
  paths: ModulePaths,
  directory: string,
): void {
  paths.lookups.directory(directory);
  listLookupDirectory(paths, directory);
}

/** Keep the entries of a directory before the first lookup in it. */
export function listLookupDirectory(
  paths: ModulePaths,
  directory: string,
): void {
  const { listings } = paths.lookups;
  const file = lookupPlace(paths, directory)?.file;
  if (file === undefined || listings.has(file)) return;
  try {
    listings.set(file, directoryEntries(file));
  } catch {
    // The request reads the directory again, and that read gives the error.
  }
}

export function directoryEntries(directory: string): DirectoryEntries {
  const files: string[] = [];
  const folders: string[] = [];
  try {
    for (const entry of fs.readdirSync(directory, { withFileTypes: true }))
      (entry.isDirectory() ? folders : files).push(entry.name);
  } catch (error) {
    if (!missingFile(error)) throw error;
  }
  return { files: files.sort(), folders: folders.sort() };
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
