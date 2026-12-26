import { layoutDigest, replacedDigest } from "./layout-facts.js";
import type { LayoutFileFact } from "./layout-facts.js";
import { lookupPlace } from "./lookup-places.js";
import type { ModulePaths } from "./module-paths.js";
import type { ViteInputs } from "./vite-plugin.js";
import type { SetupSnapshot } from "./vite-setup-snapshot.js";

/** The facts that a request has about each file that decided a layout. */
export type LayoutLookups = ReadonlyMap<string, readonly LayoutFileFact[]>;

/**
 * The files that decided a workspace layout, also when no layout matched. A
 * link has no digest, so only the snapshot of the worker holds it. A file that
 * a plugin, the setup, or an owner alias also read keeps the digest of that read.
 */
export function layoutInputs(
  { paths, pluginInputs }: ViteInputs,
  setup: SetupSnapshot,
): LayoutLookups {
  const read = new Set([
    ...pluginInputs.keys(),
    ...setup.inputs.map(({ file }) => file),
    ...setup.settings.keys(),
    ...setup.probes.keys(),
    ...paths.lookups.manifests.keys(),
  ]);
  const files = new Map<string, LayoutFileFact[]>();
  for (const fact of paths.lookups.layouts.values()) {
    if (fact.kind === "link") continue;
    if (fact.kind === "content" && fact.digest === undefined) continue;
    const file = lookupPlace(paths, fact.file)?.file;
    if (file === undefined || read.has(file)) continue;
    files.set(file, [...(files.get(file) ?? []), fact]);
  }
  return files;
}

export interface LayoutRequest {
  paths: ModulePaths;
  layouts: LayoutLookups;
  modules: ReadonlyMap<string, Uint8Array>;
  inputs: Record<string, string | null>;
  metadataInputs: Record<string, string | null>;
}

/**
 * Report the layout files of a stylesheet, or of every graph of a bundle, with
 * the state that a lookup read. The result names each file that changed after
 * its lookup, with its state at the end of the request. A plugin can write such
 * a file in each compile, so the core decides which of the two states starts a
 * rebuild. A file that is also a module keeps the digest of its used bytes. A
 * file that cannot be read is no input.
 */
export function settleLayouts(
  requests: readonly LayoutRequest[],
): Record<string, string | null> {
  const states = new Map<string, LayoutState>();
  for (const { layouts } of requests)
    for (const [file, facts] of layouts) {
      const state = states.get(file) ?? { end: layoutDigest(file) };
      states.set(file, state);
      for (const fact of facts)
        if (state.replaced === undefined)
          state.replaced = replacedDigest(fact, state.end);
    }
  const changed: Record<string, string | null> = {};
  for (const { paths, layouts, modules, inputs, metadataInputs } of requests)
    for (const file of layouts.keys()) {
      const { end, replaced } = states.get(file)!;
      const digest = modules.has(file)
        ? inputs[file]
        : replaced === undefined
          ? end
          : replaced;
      const name = paths.metadataName(file);
      if (digest !== undefined) metadataInputs[name] = inputs[file] = digest;
      const module = requests.some(({ modules }) => modules.has(file));
      if (!module && replaced !== undefined && end !== undefined)
        changed[name] = end;
    }
  return changed;
}

interface LayoutState {
  end: string | null | undefined;
  /** What a lookup read before the file changed. */
  replaced?: string | null | undefined;
}
