import path from "node:path";

import type { Metafile } from "esbuild";

import { cooperativeYield } from "./cooperative-yield.js";
import {
  besideCandidates,
  extensionOrders,
  insideCandidates,
} from "./folder-candidate-order.js";
import { lookupPlace, recordLookupPlace } from "./lookup-places.js";
import { MetafileEdges } from "./metafile-edges.js";
import type { ModulePaths } from "./module-paths.js";
import {
  packageCopies,
  recordPassedCopies,
  recordPassedFile,
} from "./package-copies.js";
import type { BundleCopies } from "./package-copies.js";
import { packageDirectories } from "./package-lookup.js";
import { recordSupplyingCopy } from "./package-supplier.js";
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
    const manifest = path.join(folder, "package.json");
    if (chosen && (inside(place.file, chosen) || inside(folder, chosen))) {
      for (const passed of manifests) recordPassedFile(paths, passed);
      manifests.push(manifest);
      break;
    }
    manifests.push(manifest);
  }
  if (!searched) return;
  for (const manifest of vacancies) paths.lookups.vacancy(manifest);
  for (const manifest of manifests) recordLookupPlace(paths, manifest);
}

/**
 * Record, for each package import of an esbuild bundle, where a nearer copy, a
 * file of a passed copy, or a better file of the copy that supplied the import
 * can win the next lookup. The bundle started at `since`.
 */
export async function recordBundlePackages(
  metafile: Metafile,
  paths: ModulePaths,
  since: bigint,
): Promise<void> {
  const aliases = Object.entries(paths.settings.aliases).sort(
    ([a], [b]) => b.length - a.length,
  );
  const edges = new MetafileEdges(metafile, paths.sourceRoot);
  const recorded = new Set<string>();
  const extensions = extensionOrders(paths.settings);
  const { mainFields } = paths.settings;
  const bundle: BundleCopies = { since, states: new Map(), bytes: 0 };
  for (const { request, selected, kind } of edges.requests(
    aliases,
    paths.configurationDirectory,
  )) {
    const pause = cooperativeYield();
    if (pause) await pause;
    const selection = edges.selection(selected);
    if (selection.kind !== "physical") continue;
    const { name, directory } = request;
    const lookup = JSON.stringify([name, directory, kind, selection.file]);
    if (recorded.has(lookup)) continue;
    recorded.add(lookup);
    const folders = [directory];
    recordNearerPackages(paths, name, folders, selection.file);
    const { file } = selection;
    const copies = packageCopies(paths, folders, name, paths.settings, {
      bundle,
      selected: file,
    });
    recordPassedCopies(paths, copies, file, bundle);
    recordSupplyingCopy(paths, {
      target: name,
      folders,
      selected: file,
      since,
      orderKey: kind,
      order: function* (target, manifest) {
        yield* besideCandidates({ ...target, kind }, extensions);
        if (target.exact) return;
        const folder = { ...target, manifest: manifest(), kind };
        yield* insideCandidates(folder, mainFields, extensions, "module");
      },
    });
  }
}
