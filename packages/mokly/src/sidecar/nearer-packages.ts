import path from "node:path";

import type { Metafile } from "esbuild";

import { cooperativeYield } from "./cooperative-yield.js";
import { lookupPlace, recordLookupPlace } from "./lookup-places.js";
import { MetafileEdges } from "./metafile-edges.js";
import type { ModulePaths } from "./module-paths.js";
import { packageDirectories } from "./package-lookup.js";
import { inside } from "./path-scope.js";
import { namedPackage } from "./specifier.js";

/**
 * Record where a nearer copy of a package can win the next lookup of `target`
 * from `directories`, in order: its `package.json` in each `node_modules` folder up to the
 * folder that supplied `chosen`. A package can name an entry outside its folder.
 * Then no folder shows where the search stopped, so each folder counts. When no
 * folder has the package, something else than the package search supplied the
 * file, so only `unplaced` records the folders.
 */
export function recordNearerPackages(
  paths: ModulePaths,
  target: string,
  directories: readonly string[],
  chosen: string | undefined,
  unplaced = false,
): void {
  const name = namedPackage(target);
  if (!name) return;
  const vacancies: string[] = [];
  const manifests: string[] = [];
  let searched = unplaced;
  for (const folder of packageDirectories(paths, name, ...directories)) {
    const place = lookupPlace(paths, folder);
    if (!place) continue;
    if (place.missing) {
      vacancies.push(path.join(place.file, "package.json"));
      continue;
    }
    searched = true;
    manifests.push(path.join(folder, "package.json"));
    if (chosen && (inside(place.file, chosen) || inside(folder, chosen))) break;
  }
  if (!searched) return;
  for (const manifest of vacancies) paths.lookups.vacancy(manifest);
  for (const manifest of manifests) recordLookupPlace(paths, manifest);
}

/** Record the nearer places of each package import of an esbuild bundle. */
export async function recordBundlePackages(
  metafile: Metafile,
  paths: ModulePaths,
  configuration: string,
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
        [request.directory],
        selection.file,
      );
  }
}
