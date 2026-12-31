import { existsSync, realpathSync } from "node:fs";
import path from "node:path";

import { lookupPlace, recordLookupDirectory } from "./lookup-places.js";
import type { ModulePaths } from "./module-paths.js";
import { recordNearerPackages } from "./nearer-packages.js";
import { importerDirectory } from "./package-directory.js";
import { ancestorNodeModules, nearestPackage } from "./package-lookup.js";
import type { PackageLocation } from "./package-lookup.js";
import { inside } from "./path-scope.js";
import { PhysicalInputs } from "./physical-inputs.js";
import { bareSpecifier, packageName } from "./specifier.js";
import { viteLookupImporter, withinRoots } from "./vite-lookup-paths.js";
import type { ViteLookup } from "./vite-resolution.js";
import { viteFile } from "./vite-urls.js";

/** One place from which a lookup asks Vite or Node for a file. */
export interface ViteCandidate {
  readonly importer: string;
  /** The Vite root of the question, when it is not the one of the setup. */
  readonly root?: string;
  /**
   * Whether a result counts, by its real path. A result that does not count is
   * not found, so the lookup goes on to the next candidate. `reached` is the name
   * that reached the lookup of Vite, when a plugin could answer or replace it.
   */
  readonly keeps: (real: () => string, reached?: string) => boolean;
}

/**
 * How one lookup searches. The selection of the file and the record of its
 * inputs both read the plan, so they follow the same search on each side.
 */
export interface ViteSearchPlan {
  /** The importer of the lookup, and the first candidate. */
  readonly from: string;
  /** The places that a lookup with the resolver of Vite tries, in order. */
  readonly candidates: readonly ViteCandidate[];
  /** The places that a lookup of the file that Node loads tries, in order. */
  readonly entries: readonly ViteCandidate[];
  /**
   * Whether the file `real`, a result of the first candidate, is in a copy that
   * counts only when the root of the selected installation has none.
   */
  readonly yields: (real: string) => boolean;
  /** The folders from which the search goes up through `node_modules`, in order. */
  readonly folders: readonly string[];
}

const anywhere = () => true;
const never = () => false;

/**
 * Plan the search for `source`: the importer, its mapped installation path,
 * then the manifest path of the package in each package root.
 *
 * Vite looks from its root for a deduped package, and for an importer that does
 * not exist, such as the one that Tailwind names. It looks from the folder of
 * the importer only when the root gives nothing. A base holds no installation,
 * so its Vite takes a copy of that folder before a copy of the root counts. So
 * the plan of a base then asks from the mapped root first. The file that Node
 * loads for a deduped package comes from the root only, as in Vite.
 *
 * With `node`, Node resolves the name, and it knows no deduped package. With
 * `probe` false, the caller records the package roots when it needs them. With
 * `rooted`, Vite looks from its root for each name.
 */
export function viteSearchPlan(
  { paths, directory, root, dedupe }: ViteLookup,
  source: string,
  importer?: string,
  { node = false, probe = true, rooted = fromRoot(importer) } = {},
): ViteSearchPlan {
  const from = viteLookupImporter(directory, importer);
  const folder = path.dirname(from);
  if (!bareSpecifier(source) || source.includes("\0")) {
    const candidates = [{ importer: from, keeps: anywhere }];
    return plain(from, candidates);
  }
  if (probe) recordPackageRoots(paths, source);
  const name = packageName(source);
  const later = new Set([
    path.join(importerDirectory(paths, source, folder), path.basename(from)),
    ...paths.dependencyRoots.map((root) =>
      path.join(root, name, "package.json"),
    ),
  ]);
  later.delete(from);
  const keeps = firstResult(paths, from, later.size > 0);
  const candidates = [
    { importer: from, keeps },
    ...[...later].map((importer) => ({ importer, keeps: anywhere })),
  ];
  const deduped = dedupe.includes(name);
  if (node || !root || !(deduped || rooted)) return plain(from, candidates);
  const own = path.resolve(root);
  // The record of a lookup without dedupe keeps its folders, and so its keys.
  const folders = deduped ? [own, folder] : [folder];
  const entry = { importer: from, root: own, keeps };
  const installed = importerDirectory(paths, source, own);
  if (installed === own) {
    const entries = deduped ? [entry] : candidates;
    return { from, candidates, entries, yields: never, folders };
  }
  const mapped = {
    importer: path.join(installed, "package.json"),
    root: installed,
    keeps: (real: () => string) => withinRoots(paths, real()),
  };
  const yields = (real: string) =>
    besideRoot(name, own, folder, real) ||
    besideOwnPackage(paths, name, { root: own, installed, folder }, real);
  return {
    from,
    candidates: [
      {
        importer: from,
        // A plugin that gives the file does the same on the head.
        keeps: (real, reached = source) =>
          keeps(real) && (reached !== source || !yields(real())),
      },
      mapped,
      ...candidates,
    ],
    entries: deduped ? [entry, mapped] : candidates,
    yields,
    folders,
  };
}

/** Whether Vite looks from its root, because the importer names no place. */
function fromRoot(importer: string | undefined): boolean {
  const file = viteFile(importer ?? "");
  // A plugin asks for a lookup from a folder with a `*` at the end.
  return !!file && !file.endsWith("*") && !existsSync(file);
}

/**
 * Whether a file that Vite found for a plugin can give its place to a copy of
 * the mapped Vite root. A side with its own installation has no other root.
 */
export function viteRootCanWin(
  { paths, dedupe }: ViteLookup,
  importer: string | undefined,
): boolean {
  return (
    borrowsInstallation(paths) &&
    (dedupe.length > 0 || !importer || fromRoot(importer))
  );
}

function borrowsInstallation({
  dependencyRoot,
  sourceRoot,
}: ModulePaths): boolean {
  return dependencyRoot !== undefined && dependencyRoot !== sourceRoot;
}

function plain(
  from: string,
  candidates: readonly ViteCandidate[],
): ViteSearchPlan {
  const folders = [path.dirname(from)];
  return { from, candidates, entries: candidates, yields: never, folders };
}

/**
 * Where a result of the first importer counts. On a side whose selected
 * installation is not its source root, when other importers follow it, a
 * repository importer keeps only a result inside the source root. An installed
 * importer there keeps the result of its own `node_modules` chain, as Node
 * does, but only inside the allowed roots. On every other lookup, each result
 * counts.
 */
function firstResult(
  paths: ModulePaths,
  importer: string,
  followed: boolean,
): ViteCandidate["keeps"] {
  if (!followed || !borrowsInstallation(paths)) return anywhere;
  return paths.repositoryOwned(importer)
    ? (real) => inside(paths.sourceRoot, real())
    : (real) => withinRoots(paths, real());
}

/**
 * Whether the file `real` is in a copy of the package that only the importer in
 * `folder` reaches, and not the Vite root.
 */
function besideRoot(
  name: string,
  root: string,
  folder: string,
  real: string,
): boolean {
  const shared = new Set(ancestorNodeModules(root));
  for (const modules of ancestorNodeModules(folder)) {
    if (shared.has(modules)) return false;
    try {
      if (inside(realpathSync(path.join(modules, name)), real)) return true;
    } catch {
      // This folder has no copy that the search could take.
    }
  }
  return false;
}

/**
 * Whether the file `real` is in the package `name` that also holds the importer
 * in `folder`, and the search from the Vite root finds only installed packages
 * that are not this one. Vite looks for a package in itself only when the search
 * starts inside it. A link can lead to the package, and an installed copy with
 * its version can hold its files, so the importer then keeps its own file.
 */
function besideOwnPackage(
  paths: ModulePaths,
  name: string,
  {
    root,
    installed,
    folder,
  }: { root: string; installed: string; folder: string },
  real: string,
): boolean {
  const own = packageAround(folder);
  if (
    !own ||
    identity(own)[0] !== name ||
    !inside(own.directory, real) ||
    identity(packageAround(root))[0] === name
  )
    return false;
  const working = packageAround(importerDirectory(paths, name, own.directory));
  const held = JSON.stringify(identity(working ?? own));
  let other = false;
  for (const modules of ancestorNodeModules(installed)) {
    const copy = packageAround(path.join(modules, name), true);
    if (!copy || !withinRoots(paths, copy.directory)) continue;
    const linked = paths.dependencyDirectory(copy.directory) === undefined;
    if (linked || JSON.stringify(identity(copy)) === held) return false;
    other = true;
  }
  return other;
}

/** The package that holds a folder, or with `exact` the package at it, by its real path. */
function packageAround(
  folder: string,
  exact = false,
): PackageLocation | undefined {
  try {
    const real = realpathSync(folder);
    const inputs = new PhysicalInputs();
    const found = nearestPackage(inputs, real, false, false, true);
    return exact && found?.directory !== real ? undefined : found;
  } catch {
    // A folder that cannot be read holds no package that the search could take.
    return undefined;
  }
}

function identity(found: PackageLocation | undefined): readonly unknown[] {
  return ["name", "version"].map((field) => found?.manifest.first(field));
}

/** Record the place of a package in each package root, when a request can report it. */
export function recordPackageRoots(paths: ModulePaths, source: string): void {
  if (!bareSpecifier(source) || source.includes("\0")) return;
  for (const root of paths.dependencyRoots) {
    const pkg = path.join(root, packageName(source));
    recordLookupDirectory(paths, root);
    if (!lookupPlace(paths, pkg)) continue;
    recordLookupDirectory(paths, pkg);
    paths.lookups.file(path.join(pkg, "package.json"));
  }
}

/** Record where a nearer copy of the package `target` can win its next lookup. */
export function recordVitePackage(
  paths: ModulePaths,
  { folders }: ViteSearchPlan,
  target: string,
  selected: string | undefined,
  unplaced?: boolean,
): void {
  recordNearerPackages(paths, target, folders, selected, unplaced);
}
