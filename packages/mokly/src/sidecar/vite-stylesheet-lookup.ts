import path from "node:path";

import { recordPassedCopies } from "./package-copies.js";
import { canonicalCandidate } from "./resolution-inputs.js";
import { bareSpecifier } from "./specifier.js";
import { listVitePath, recordVitePath } from "./vite-lookup-paths.js";
import { missingTarget, recordMissingVitePath } from "./vite-missing-paths.js";
import type { VitePathOptions } from "./vite-missing-paths.js";
import { vitePackageCopies } from "./vite-package-copies.js";
import { customAlias, viteRenamed } from "./vite-plugin-lookup.js";
import type { ViteLookup } from "./vite-resolution.js";
import { SearchFailures } from "./vite-resolve-dispatch.js";
import {
  recordPackageRoots,
  recordVitePackage,
  recordViteSupplier,
} from "./vite-search-plan.js";
import type { ViteCandidate } from "./vite-search-plan.js";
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
  source = await lookup.withOwnerAlias(source, importer);
  const target = await lookup.aliased(source, importer);
  const plan = lookup.plan(target, importer, { probe: false });
  const { from } = plan;
  const recordLinks = (selected: string) =>
    recordStylesheetLinks(
      lookup,
      { source, target, from, selected },
      way,
      options,
    );
  const local = await listVitePath(lookup, target, from, true);
  const copies = vitePackageCopies(paths, plan, target, options, true);
  const preferred = await preferRelative(source, from);
  // A bare name also selects a local file, which wins over the package.
  const chosen = preferred && viteFile(preferred);
  await recordVitePath(lookup, local, chosen, options);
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
  // Without dedupe, only the first candidate ends the record, which keeps its keys.
  const rooted = plan.folders.length > 1;
  const reached = customAlias(lookup, source) ? "" : target;
  const failures = new SearchFailures();
  let recorded = false;
  const record = (supplier?: string) => {
    if (!recorded) recordVitePackage(paths, plan, target, supplier, true);
    recorded = true;
  };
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
    if (failures.refuses(!keeps(() => selected.file, reached))) return;
    record(first || rooted ? file : undefined);
    recordPassedCopies(paths, copies, selected.file);
    recordViteSupplier(paths, plan, target, selected.file, options);
    const confined = await lookup
      .resolveFile(file, target, selected)
      .catch(missingTarget(lookup, file, from, options));
    await paths.dependencyUsage.resolved(source, path.dirname(from), confined);
    // A name that also selects a package needs no link beside the stylesheet.
    if (!bareSpecifier(target)) await recordLinks(confined);
    return confined + resolved.slice(file.length);
  };
  try {
    for (const [index, candidate] of plan.candidates.entries()) {
      if (index === 1) recordPackageRoots(paths, target);
      const first = index === 0;
      const selected = await select(candidate, first).catch(
        (error: unknown) => {
          // A plugin can handle the name that Vite gave back.
          if (!renamed) failures.hold(error);
        },
      );
      if (selected) return selected;
    }
  } finally {
    record();
  }
  failures.end();
  recordMissingVitePath(lookup, target, from, options, true);
  return renamed ? preferred : undefined;
}
