import type { DirectoryListing } from "./resolution-lookups.js";
import type { ViteInputs } from "./vite-plugin.js";
import type { ViteLookup } from "./vite-resolution.js";

/** The lookup directories that changed during the last request of each owner. */
export type ChangedDirectories = Map<string, ReadonlySet<string>>;

interface Directories {
  inputDirectories: Record<string, string[]>;
  listings: ReadonlyMap<string, DirectoryListing>;
}

/**
 * Give each lookup directory that changed during a request its entries at the
 * lookup, so that the next check starts the request again. A plugin can write
 * into a directory in each compile. So a directory that also changed during the
 * last request of `owner`, a stylesheet or the modules, keeps its later entries,
 * and no rebuild follows. Return the listings that replaced the later ones.
 */
export function keepLookupListings(
  lookup: ViteLookup,
  owner: string,
  directories: Record<string, string[]>,
): Map<string, DirectoryListing> {
  const kept = new Map<string, DirectoryListing>();
  const before = lookup.changedDirectories.get(owner);
  const changed = new Set<string>();
  for (const [directory, entries] of lookup.paths.lookups.listings) {
    const later = directories[directory];
    if (!later) continue;
    const names = [...entries]
      .flatMap(([name, folder]) => (folder ? [] : [name]))
      .sort();
    if (sameNames(names, later)) continue;
    changed.add(directory);
    if (before?.has(directory)) continue;
    directories[directory] = names;
    kept.set(directory, entries);
  }
  lookup.changedDirectories.set(owner, changed);
  return kept;
}

/**
 * Merge the directories of the graphs, which compile one after the other. A
 * directory that changed between two graphs keeps its first entries, also with
 * the limit of one more rebuild.
 */
export function mergeLookupListings(
  { lookup, paths }: ViteInputs,
  graphs: readonly Directories[],
) {
  const inputDirectories: Record<string, string[]> = {};
  const owner = "\0graphs";
  const before = lookup.changedDirectories.get(owner);
  const changed = new Set(
    graphs.flatMap(({ listings }) => [...listings.keys()]),
  );
  for (const graph of graphs)
    for (const [directory, names] of Object.entries(graph.inputDirectories)) {
      const first = inputDirectories[directory];
      if (first && !sameNames(first, names)) {
        changed.add(directory);
        if (!before?.has(directory)) continue;
      }
      inputDirectories[directory] = names;
    }
  lookup.changedDirectories.set(owner, changed);
  return {
    inputDirectories,
    metadataDirectories: Object.fromEntries(
      Object.entries(inputDirectories).map(([directory, names]) => [
        paths.metadataName(directory),
        names,
      ]),
    ),
  };
}

function sameNames(first: readonly string[], second: readonly string[]) {
  return JSON.stringify(first) === JSON.stringify(second);
}
