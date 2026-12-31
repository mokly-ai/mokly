import path from "node:path";

import { canonicalCandidate } from "./resolution-inputs.js";
import { bareSpecifier } from "./specifier.js";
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
import { viteRenamed } from "./vite-plugin-lookup.js";
import type { ViteLookup } from "./vite-resolution.js";
import { recordStylesheetLinks } from "./vite-stylesheet-links.js";
import type { StylesheetWay } from "./vite-stylesheet-links.js";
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
  way: StylesheetWay,
  options: VitePathOptions,
): Promise<string | undefined> {
  const { paths } = lookup;
  const written = source;
  source = await lookup.withOwnerAlias(source, importer);
  const from = viteLookupImporter(lookup.directory, importer);
  const target = await lookup.aliased(source, importer);
  const recordLinks = (selected: string) =>
    recordStylesheetLinks(
      lookup,
      { source: written, target, from, selected },
      way,
      options,
    );
  const local = await listVitePath(lookup, target, from, true);
  const preferred = await preferRelative(source, from);
  // A bare name also selects a local file, which wins over the package.
  const chosen = preferred && viteFile(preferred);
  await recordVitePath(lookup, local, chosen);
  const renamed = !chosen && viteRenamed(source, target, preferred);
  if (preferred && !chosen && !renamed) return preferred;
  if (chosen) {
    const packageId = await resolvePackage(source, from).catch(() => undefined);
    if (!packageId || viteFile(packageId) !== chosen) {
      const confined = await paths
        .resolve(chosen)
        .catch(missingTarget(lookup, chosen, from, options));
      await recordLinks(confined);
      return confined + preferred.slice(chosen.length);
    }
  }
  recordVitePackage(lookup, target, from, chosen, true);
  const candidates = lookup.importers(target, importer, false);
  const select = async (index: number, candidate: string) => {
    const resolved =
      index === 0 ? preferred : await resolvePackage(source, candidate);
    const file = resolved && viteFile(resolved);
    if (!file) return resolved === target ? undefined : resolved;
    const selected = await canonicalCandidate(file);
    if (!viteKeepsResult(paths, candidates, index, () => selected.file)) return;
    const confined = await lookup
      .resolveFile(file, target, selected)
      .catch(missingTarget(lookup, file, from, options));
    await paths.dependencyUsage.resolved(source, path.dirname(from), confined);
    // A name that also selects a package needs no link beside the stylesheet.
    if (!bareSpecifier(target)) await recordLinks(confined);
    return confined + resolved.slice(file.length);
  };
  for (const [index, candidate] of candidates.importers.entries()) {
    if (index === 1) recordPackageRoots(paths, target);
    const selected = await select(index, candidate).catch((error: unknown) => {
      // A plugin can handle the name that Vite gave back.
      if (!renamed) throw error;
    });
    if (selected) return selected;
  }
  recordMissingVitePath(lookup, target, from, options, true);
  return renamed ? preferred : undefined;
}
