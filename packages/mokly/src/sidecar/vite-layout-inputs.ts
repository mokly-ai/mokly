import { layoutDigest } from "./layout-facts.js";
import { lookupPlace } from "./lookup-places.js";
import type { ModulePaths } from "./module-paths.js";
import type { ViteInputs } from "./vite-plugin.js";
import type { SetupSnapshot } from "./vite-setup-snapshot.js";

/**
 * The files that decided a workspace layout, also when no layout matched. A
 * link has no digest, so only the snapshot of the worker holds it. A file that
 * a plugin, the setup, or an owner alias also read keeps the digest of that read.
 */
export function layoutInputs(
  { paths, pluginInputs }: ViteInputs,
  setup: SetupSnapshot,
): ReadonlySet<string> {
  const read = new Set([
    ...pluginInputs.keys(),
    ...setup.inputs.map(({ file }) => file),
    ...setup.settings.keys(),
    ...setup.probes.keys(),
    ...paths.lookups.manifests.keys(),
  ]);
  const files = new Set<string>();
  for (const fact of paths.lookups.layouts.values()) {
    if (fact.kind === "link") continue;
    if (fact.kind === "content" && fact.digest === undefined) continue;
    const file = lookupPlace(paths, fact.file)?.file;
    if (file !== undefined && !read.has(file)) files.add(file);
  }
  return files;
}

/**
 * Report the layout files with their state at the end of the request. A plugin
 * can write such a file in each compile, so an earlier state starts a rebuild
 * each time. A file that is also a module keeps the digest of its used bytes. A
 * file that cannot be read is no input.
 */
export function settleLayouts(request: {
  paths: ModulePaths;
  layouts: ReadonlySet<string>;
  modules: ReadonlyMap<string, Uint8Array>;
  inputs: Record<string, string | null>;
  metadataInputs: Record<string, string | null>;
}): void {
  const { paths, layouts, modules, inputs, metadataInputs } = request;
  for (const file of layouts) {
    const digest = modules.has(file) ? inputs[file] : layoutDigest(file);
    if (digest === undefined) continue;
    metadataInputs[paths.metadataName(file)] = inputs[file] = digest;
  }
}
