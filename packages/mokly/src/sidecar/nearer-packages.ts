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
 * from `directory`: its `package.json` in each `node_modules` folder up to the
 * folder that supplied `chosen`. A package can name an entry outside its folder,
 * so without such a folder, the first folder with the package supplied it. With
 * no installed package, something else than the package search supplied the file,
 * so only `unplaced` records the folders.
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
  const vacant = new Set<string>();
  const manifests: string[] = [];
  let installed: number | undefined;
  for (const folder of packageDirectories(paths, name, directory)) {
    const place = lookupPlace(paths, folder);
    if (!place) continue;
    const manifest = path.join(
      place.missing ? place.file : folder,
      "package.json",
    );
    manifests.push(manifest);
    if (place.missing) {
      vacant.add(manifest);
      continue;
    }
    if (chosen && (inside(place.file, chosen) || inside(folder, chosen))) {
      installed = manifests.length;
      break;
    }
    if (!unplaced && lookupPlace(paths, manifest)?.missing === false)
      installed ??= manifests.length;
  }
  const nearer = installed ?? (unplaced ? manifests.length : 0);
  for (const manifest of manifests.slice(0, nearer))
    if (vacant.has(manifest)) paths.lookups.vacancy(manifest);
    else recordLookupPlace(paths, manifest);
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
