import fs from "node:fs";
import path from "node:path";

import type { Metafile } from "esbuild";

import { cooperativeYield } from "./cooperative-yield.js";
import { missingFile } from "./file-digests.js";
import { MetafileEdges } from "./metafile-edges.js";
import { withinRoots } from "./module-path-errors.js";
import type { ModulePaths } from "./module-paths.js";
import { packageDirectories } from "./package-lookup.js";
import { inside } from "./path-scope.js";
import type { CanonicalCandidate } from "./resolution-inputs.js";
import { namedPackage } from "./specifier.js";

type Places = Map<string, CanonicalCandidate | undefined>;

const requests = new WeakMap<ModulePaths, Places>();

/**
 * Record where a nearer copy of a package can win the next lookup of `target`
 * from `directory`: its `package.json` in each `node_modules` folder up to the
 * folder that supplied `chosen`. A place that a request cannot report fails
 * nothing, because the lookup made its choice without it. With `chosen` alone
 * in no such folder, something else than the package search supplied it, so
 * only `unplaced` records the folders.
 */
export function recordNearerPackages(
  paths: ModulePaths,
  target: string,
  directory: string,
  chosen: string | undefined,
  unplaced = false,
): void {
  const name = namedPackage(target);
  if (!name) return;
  const manifests: string[] = [];
  for (const candidate of packageDirectories(paths, name, directory)) {
    const manifest = path.join(candidate, "package.json");
    if (place(paths, manifest)) manifests.push(manifest);
    const real = place(paths, candidate);
    if (chosen && real && supplied(paths, candidate, real, chosen)) {
      unplaced = true;
      break;
    }
  }
  if (unplaced) for (const manifest of manifests) paths.lookups.file(manifest);
}

/** Record the nearer places of each package import and each peer of an esbuild bundle. */
export async function recordBundlePackages(
  metafile: Metafile,
  paths: ModulePaths,
  configuration: string,
  peers: Readonly<Record<string, string | null>>,
): Promise<void> {
  const aliases = Object.entries(paths.settings.aliases).sort(
    ([a], [b]) => b.length - a.length,
  );
  const edges = new MetafileEdges(metafile, paths.sourceRoot);
  for (const { request, selected } of edges.requests(aliases, configuration)) {
    const pause = cooperativeYield();
    if (pause) await pause;
    const selection = edges.selection(selected);
    if (selection.kind === "physical")
      recordNearerPackages(
        paths,
        request.name,
        request.directory,
        selection.file,
      );
  }
  for (const [name, file] of Object.entries(peers))
    if (file) recordNearerPackages(paths, name, configuration, file);
}

function supplied(
  paths: ModulePaths,
  candidate: string,
  real: string,
  chosen: string,
): boolean {
  return (
    inside(real, chosen) ||
    inside(candidate, chosen) ||
    inside(paths.location(real).file, chosen)
  );
}

/** The real path of a place that a request can report. */
function place(paths: ModulePaths, file: string): string | undefined {
  let places = requests.get(paths);
  if (!places) requests.set(paths, (places = new Map()));
  try {
    const found = canonical(places, file);
    return found && withinRoots(paths, found.file) ? found.file : undefined;
  } catch {
    return undefined;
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
  let found: CanonicalCandidate | undefined;
  if (parent === file) found = { file, missing: false };
  else if (folder?.missing)
    found = {
      file: path.join(folder.file, path.basename(file)),
      missing: true,
    };
  else if (folder)
    try {
      found = { file: fs.realpathSync.native(file), missing: false };
    } catch (error) {
      if (missingFile(error))
        found = {
          file: path.join(folder.file, path.basename(file)),
          missing: true,
        };
    }
  places.set(file, found);
  return found;
}
