import path from "node:path";

import { canonicalCandidate } from "./resolution-inputs.js";
import {
  listVitePath,
  recordPackageRoots,
  recordVitePackage,
  recordVitePath,
  viteKeepsResult,
  viteLookupImporter,
} from "./vite-lookup-paths.js";
import { missingTarget, recordMissingVitePath } from "./vite-missing-paths.js";
import type { VitePathOptions } from "./vite-missing-paths.js";
import type { ViteLookup } from "./vite-resolution.js";
import { viteFile } from "./vite-urls.js";

type StylesheetResolve = (
  source: string,
  importer: string,
) => Promise<string | undefined>;

/** Use Vite's original stylesheet choice and check whether it needed relative preference. */
export async function resolveViteStylesheet(
  lookup: ViteLookup,
  source: string,
  importer: string | undefined,
  preferRelative: StylesheetResolve,
  resolvePackage: StylesheetResolve,
  options: VitePathOptions,
): Promise<string | undefined> {
  const { paths } = lookup;
  source = await lookup.withOwnerAlias(source, importer);
  const from = viteLookupImporter(lookup.directory, importer);
  const target = await lookup.aliased(source, importer);
  const local = await listVitePath(lookup, target, from, true);
  const preferred = await preferRelative(source, from);
  // A bare name also selects a local file, which wins over the package.
  const chosen = preferred && viteFile(preferred);
  await recordVitePath(lookup, local, chosen);
  if (chosen) {
    const packageId = await resolvePackage(source, from).catch(() => undefined);
    if (!packageId || viteFile(packageId) !== chosen)
      return (
        (await paths
          .resolve(chosen)
          .catch(missingTarget(lookup, chosen, from, options))) +
        preferred.slice(chosen.length)
      );
  }
  recordVitePackage(lookup, target, from, chosen, true);
  const candidates = lookup.importers(target, importer, false);
  for (const [index, candidate] of candidates.importers.entries()) {
    if (index === 1) recordPackageRoots(paths, target);
    const resolved =
      index === 0 ? preferred : await resolvePackage(source, candidate);
    const file = resolved && viteFile(resolved);
    if (!file) continue;
    const selected = await canonicalCandidate(file);
    if (!viteKeepsResult(paths, candidates, index, () => selected.file))
      continue;
    const confined = await lookup
      .resolveFile(file, target, selected)
      .catch(missingTarget(lookup, file, from, options));
    await paths.dependencyUsage.resolved(source, path.dirname(from), confined);
    return confined + resolved.slice(file.length);
  }
  recordMissingVitePath(lookup, target, from, options, true);
  // An alias to a missing package or to a virtual module comes back as its name.
  return chosen ? undefined : preferred;
}
