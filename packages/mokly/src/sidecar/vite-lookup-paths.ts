import fs from "node:fs/promises";
import path from "node:path";

import { missingFile } from "./file-digests.js";
import {
  listLookupDirectory,
  recordLookupDirectory,
  recordLookupPlace,
} from "./lookup-places.js";
import { OutsideRootsError } from "./module-path-errors.js";
import { missingImports } from "./missing-imports.js";
import type { PathLookup } from "./missing-imports.js";
import type { ModulePaths } from "./module-paths.js";
import { recordNearerPackages } from "./nearer-packages.js";
import { importerDirectory } from "./package-directory.js";
import { inside } from "./path-scope.js";
import { canonicalCandidate } from "./resolution-inputs.js";
import { bareSpecifier, packageName } from "./specifier.js";
import type { ViteLookup } from "./vite-resolution.js";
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

/**
 * One order serves Vite resolution and the config's synchronous Node imports.
 * With `probe` false, the caller records the package roots when it needs them.
 */
export function viteLookupImporters(
  paths: ModulePaths,
  directory: string,
  source: string,
  importer?: string,
  probe = true,
): ViteLookupImporters {
  const file = viteLookupImporter(directory, importer);
  if (!bareSpecifier(source) || source.includes("\0"))
    return { importers: [file], first: "anywhere" };
  const selected = importerDirectory(paths, source, path.dirname(file));
  if (probe) recordPackageRoots(paths, source);
  const importers = [
    ...new Set([
      file,
      path.join(selected, path.basename(file)),
      ...paths.dependencyRoots.map((root) =>
        path.join(root, packageName(source), "package.json"),
      ),
    ]),
  ];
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

/** Record the place of a package in each package root. */
export function recordPackageRoots(paths: ModulePaths, source: string): void {
  if (!bareSpecifier(source) || source.includes("\0")) return;
  for (const root of paths.dependencyRoots) {
    const pkg = path.join(root, packageName(source));
    recordLookupDirectory(paths, root);
    recordLookupDirectory(paths, pkg);
    paths.lookups.file(path.join(pkg, "package.json"));
  }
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

/**
 * Record where a new file can win the next lookup of `target`, a path that the
 * importer at `from` names. A path that names a file exactly has no such place.
 * Else a file can appear beside it, with an extension or a prefix, or in the
 * folder at the path: a `package.json` or an index file.
 */
export async function recordVitePath(
  { paths }: ViteLookup,
  local: string | undefined,
  selected: string | undefined,
): Promise<void> {
  if (local === undefined || local === selected) return;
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

/**
 * Record each file that can give `target` a target after a lookup of a path that found nothing.
 * Only a failed request reports them. An unmapped package or alias names no path.
 */
export function recordMissingVitePath(
  lookup: ViteLookup,
  target: string,
  from: string,
  settings: PathLookup,
): void {
  const local = lookupPath(lookup, target, from);
  if (local !== undefined)
    missingImports(lookup.paths).recordPath(local, settings);
}

/** The path that a lookup names, when a request can report it. */
function lookupPath(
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

/** Record where a nearer copy of the package `target` can win its next lookup. */
export function recordVitePackage(
  { paths, root, dedupe }: ViteLookup,
  target: string,
  from: string,
  selected: string | undefined,
  unplaced?: boolean,
): void {
  // Vite looks for a deduped package from its root.
  const directory = dedupe.includes(packageName(target))
    ? root
    : path.dirname(from);
  recordNearerPackages(paths, target, directory, selected, unplaced);
}

/** Record where a new file can win the lookup of a module import. */
export async function recordViteImport(
  lookup: ViteLookup,
  target: string,
  from: string,
  selected: string,
  local: string | undefined,
): Promise<void> {
  if (bareSpecifier(target)) recordVitePackage(lookup, target, from, selected);
  else await recordVitePath(lookup, local, selected);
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
