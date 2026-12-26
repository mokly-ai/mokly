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

/** A layout file that changed after a lookup of the request read it. */
export interface ChangedLayout {
  /** The requests whose own lookup read the earlier state. */
  requests: Set<LayoutRequest>;
  file: string;
  name: string;
  read: string | null;
  end: string | null;
}

/**
 * Report the layout files of a stylesheet, or of every graph of a bundle, with
 * the state that its lookups read. The result gives both states of each file
 * that changed after a lookup. A plugin can write such a file in each compile,
 * so the core decides which of the two starts a rebuild. A file that is also a
 * module keeps the digest of its used bytes. A file that cannot be read at the
 * lookup or at the end is no input.
 */
export function settleLayouts(
  requests: readonly LayoutRequest[],
): ChangedLayout[] {
  const ends = new Map<string, string | null | undefined>();
  const changed = new Map<string, ChangedLayout>();
  for (const request of requests) {
    const { paths, layouts, modules, inputs, metadataInputs } = request;
    for (const [file, facts] of layouts) {
      if (!ends.has(file)) ends.set(file, layoutDigest(file));
      const end = ends.get(file);
      const name = paths.metadataName(file);
      if (modules.has(file)) {
        const used = inputs[file];
        if (used !== undefined) metadataInputs[name] = used;
        continue;
      }
      if (end === undefined) continue;
      const read = facts
        .map((fact) => replacedDigest(fact, end))
        .find((digest) => digest !== undefined);
      metadataInputs[name] = inputs[file] = read === undefined ? end : read;
      if (read === undefined) continue;
      const layout = changed.get(file) ?? {
        requests: new Set(),
        file,
        name,
        read,
        end,
      };
      layout.requests.add(request);
      changed.set(file, layout);
    }
  }
  return [...changed.values()].filter(
    ({ file }) => !requests.some(({ modules }) => modules.has(file)),
  );
}

/** The state at the end of each changed file, by its logical name. */
export function endStates(
  changed: readonly ChangedLayout[],
): Record<string, string | null> {
  return Object.fromEntries(changed.map(({ name, end }) => [name, end]));
}
