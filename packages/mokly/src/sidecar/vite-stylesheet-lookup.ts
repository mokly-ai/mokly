import path from "node:path";

import { packageDirectories } from "./package-lookup.js";
import { canonicalCandidate } from "./resolution-inputs.js";
import {
  recordVitePath,
  viteKeepsResult,
  viteLookupImporter,
  viteProbe,
} from "./vite-lookup-paths.js";
import { namedPackage } from "./vite-owner-aliases.js";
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
  index = true,
): Promise<string | undefined> {
  const { paths } = lookup;
  source = await lookup.withOwnerAlias(source, importer);
  const from = viteLookupImporter(lookup.directory, importer);
  const target = await lookup.aliased(source, importer);
  const preferred = await preferRelative(source, from);
  // A bare name also selects a local file, which wins over the package.
  await recordVitePath(
    lookup,
    target,
    from,
    preferred && viteFile(preferred),
    index,
  );
  if (preferred) {
    const file = viteFile(preferred);
    if (!file) return preferred;
    const packageId = await resolvePackage(source, from).catch(() => undefined);
    if (!packageId || viteFile(packageId) !== file)
      return (await paths.resolve(file)) + preferred.slice(file.length);
  }
  await recordNearerPackages(lookup, target, path.dirname(from));
  const candidates = lookup.importers(target, importer);
  for (const [index, candidate] of candidates.importers.entries()) {
    const resolved =
      index === 0 ? preferred : await resolvePackage(source, candidate);
    if (!resolved) continue;
    const file = viteFile(resolved);
    if (!file) return resolved;
    const selected = await canonicalCandidate(file);
    if (!viteKeepsResult(paths, candidates, index, () => selected.file))
      continue;
    const confined = await lookup.resolveFile(file, target, selected);
    await paths.dependencyUsage.resolved(source, path.dirname(from), confined);
    return confined + resolved.slice(file.length);
  }
}

/**
 * A package that appears in a nearer `node_modules` wins the next lookup. Vite
 * passes a folder with no manifest, and looks for a deduped package from its
 * root.
 */
async function recordNearerPackages(
  { paths, root, dedupe }: ViteLookup,
  target: string,
  directory: string,
): Promise<void> {
  const name = namedPackage(target);
  if (!name) return;
  if (dedupe.includes(name)) directory = root;
  for (const candidate of packageDirectories(paths, name, directory)) {
    const manifest = path.join(candidate, "package.json");
    const probe = await viteProbe(paths, manifest);
    if (!probe) continue;
    paths.lookups.file(manifest);
    if (!probe.missing) return;
  }
}
