import fs from "node:fs/promises";
import path from "node:path";

import { missingFile, skippedMetadata } from "./file-digests.js";
import {
  listLookupDirectory,
  recordLookupDirectory,
  recordLookupPlace,
} from "./lookup-places.js";
import type { PathLookup } from "./missing-imports.js";
import { OutsideRootsError } from "./module-path-errors.js";
import type { ModulePaths } from "./module-paths.js";
import { inside } from "./path-scope.js";
import { canonicalCandidate } from "./resolution-inputs.js";
import { bareSpecifier } from "./specifier.js";
import type { VitePathOptions } from "./vite-missing-paths.js";
import type { ViteLookup } from "./vite-resolution.js";
import { viteFile } from "./vite-urls.js";

/**
 * Whether the boundary check of `ModulePaths.location` accepts a real path:
 * inside the source root, the repository mapping, or a selected dependency
 * root.
 */
export function withinRoots(paths: ModulePaths, real: string): boolean {
  try {
    paths.location(real);
    return true;
  } catch (error) {
    if (error instanceof OutsideRootsError) return false;
    throw error;
  }
}

/** Whether a lookup input can be reported: a path of the source or of a selected installation. */
export function viteLookupInput(paths: ModulePaths, file: string): boolean {
  return (
    inside(paths.sourceRoot, file) ||
    paths.dependencyDirectory(file) !== undefined
  );
}

/**
 * The real path of a place where a new file can win, or nothing when a request
 * cannot report that place: a link leads out of the allowed roots, or the path
 * cannot be read. Vite made its choice without the place, so it fails nothing.
 */
export async function viteProbe(
  paths: ModulePaths,
  file: string,
): Promise<string | undefined> {
  try {
    const probe = await canonicalCandidate(file);
    return withinRoots(paths, probe.file) ? probe.file : undefined;
  } catch {
    return undefined;
  }
}

/** What a lookup with the `options` of a Vite resolver tries. */
export function pathLookup({
  extensions = [],
  mainFields = [],
  tryPrefix,
}: VitePathOptions): PathLookup {
  return {
    mainFields,
    resolveExtensions: extensions,
    ...(tryPrefix && { prefix: tryPrefix }),
  };
}

/**
 * Record where a new file can win the next lookup of `target`, a path that the
 * importer at `from` names. A path that names a file exactly has no such place.
 * Else a file can appear beside it, with an extension or a prefix, or in the
 * folder at the path: a `package.json` or an index file.
 */
export async function recordVitePath(
  { paths, pathOptions }: ViteLookup,
  local: string | undefined,
  selected: string | undefined,
  options = pathOptions,
): Promise<void> {
  if (local === undefined || local === selected) return;
  paths.lookups.opened({ base: local, lookup: pathLookup(options) });
  const parent = path.dirname(local);
  if (selected !== undefined && path.dirname(selected) === parent) {
    recordLookupDirectory(paths, parent);
    return;
  }
  for (const directory of [parent, local])
    if (await viteProbe(paths, directory))
      recordLookupDirectory(paths, directory);
}

/**
 * Before a lookup of a path that names no file exactly, keep the entries of the
 * directories that `recordVitePath` can record. Return the path for it. Only a
 * stylesheet import reads a bare name as a path.
 */
export async function listVitePath(
  lookup: ViteLookup,
  target: string,
  from: string,
  bare = false,
): Promise<string | undefined> {
  if (!bare && bareSpecifier(target)) return;
  const local = lookupPath(lookup, target, from);
  if (local === undefined) return;
  const info = await fs.stat(local).catch(() => undefined);
  if (info?.isFile()) return;
  for (const directory of [path.dirname(local), local])
    listLookupDirectory(lookup.paths, directory);
  return local;
}

/** The path that a lookup names, when a request can report it. */
export function lookupPath(
  { paths, root }: ViteLookup,
  target: string,
  from: string,
): string | undefined {
  const named = viteFile(target);
  // A virtual module, a `#` import, and a URL name no path.
  if (target.includes("\0") || (!named && /^(?:#|[a-z]+:)/i.test(target)))
    return;
  const name = named ?? target.replace(/[?#].*$/, "");
  let local = path.resolve(path.dirname(from), name);
  // Vite reads such a path from its root.
  if (name.startsWith("/") && !viteLookupInput(paths, local))
    local = path.join(root, name);
  return viteLookupInput(paths, local) ? local : undefined;
}

/**
 * Record the file of the public directory that Vite takes before each lookup of
 * a path from the root. Return whether it exists. Vite compares the exact path
 * with its list of public files. The setup never reads the file, so it stays out
 * of the setup inputs.
 */
export function recordVitePublicFile(
  { paths }: ViteLookup,
  source: string,
  publicDir: string,
): boolean {
  const name = source.replace(/[?#].*$/, "");
  if (
    !publicDir ||
    !name.startsWith("/") ||
    path.posix.normalize(name) !== name
  )
    return false;
  const file = recordLookupPlace(paths, path.join(publicDir, name));
  // A disk without case can find a file that the list names in another case.
  return !!file?.endsWith(path.normalize(name));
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

/** Whether the `exports` of a package refuse a lookup. */
export function refusedImport(error: unknown): boolean {
  const { code } = (error ?? {}) as NodeJS.ErrnoException;
  return code === "ERR_PACKAGE_PATH_NOT_EXPORTED";
}

export function viteMissingModule(source: string): Error {
  return Object.assign(new Error(`could not resolve ${source}`), {
    code: "MODULE_NOT_FOUND",
  });
}

export async function viteExistingImporter(
  file: string,
): Promise<string | undefined> {
  try {
    if ((await fs.stat(file)).isFile()) return file;
  } catch (error) {
    if (!skippedMetadata(error)) throw error;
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
