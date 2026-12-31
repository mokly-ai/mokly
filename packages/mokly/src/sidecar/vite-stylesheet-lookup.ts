import path from "node:path";

import { canonicalCandidate } from "./resolution-inputs.js";
import {
  listVitePath,
  recordVitePath,
  viteLookupImporter,
} from "./vite-lookup-paths.js";
import { missingTarget, recordMissingVitePath } from "./vite-missing-paths.js";
import type { VitePathOptions } from "./vite-missing-paths.js";
import {
  recordPassedCopies,
  vitePackageCopies,
} from "./vite-package-copies.js";
import { viteRenamed } from "./vite-plugin-lookup.js";
import type { ViteLookup } from "./vite-resolution.js";
import { recordPackageRoots, recordVitePackage } from "./vite-search-plan.js";
import type { ViteCandidate } from "./vite-search-plan.js";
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
  const plan = lookup.plan(target, importer, { probe: false });
  const copies = vitePackageCopies(paths, plan, target, options);
  const preferred = await preferRelative(source, from);
  // A bare name also selects a local file, which wins over the package.
  const chosen = preferred && viteFile(preferred);
  await recordVitePath(lookup, local, chosen);
  const renamed = !chosen && viteRenamed(source, target, preferred);
  if (preferred && !chosen && !renamed) return preferred;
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
  const supplier = chosen && !plan.yields(chosen) ? chosen : undefined;
  recordVitePackage(paths, plan, target, supplier, true);
  const select = async (
    { importer: candidate, keeps }: ViteCandidate,
    first: boolean,
  ) => {
    const resolved = first
      ? preferred
      : await resolvePackage(source, candidate);
    const file = resolved && viteFile(resolved);
    if (!file) return resolved === target ? undefined : resolved;
    const selected = await canonicalCandidate(file);
    if (!keeps(() => selected.file)) return;
    recordPassedCopies(paths, copies, selected.file);
    const confined = await lookup
      .resolveFile(file, target, selected)
      .catch(missingTarget(lookup, file, from, options));
    await paths.dependencyUsage.resolved(source, path.dirname(from), confined);
    return confined + resolved.slice(file.length);
  };
  for (const [index, candidate] of plan.candidates.entries()) {
    if (index === 1) recordPackageRoots(paths, target);
    const first = index === 0;
    const selected = await select(candidate, first).catch((error: unknown) => {
      // A plugin can handle the name that Vite gave back.
      if (!renamed) throw error;
    });
    if (selected) return selected;
  }
  recordMissingVitePath(lookup, target, from, options, true);
  return renamed ? preferred : undefined;
}
