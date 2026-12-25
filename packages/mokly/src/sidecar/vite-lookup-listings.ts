import { cooperativeYield } from "./cooperative-yield.js";
import { directoryEntries } from "./lookup-places.js";
import type { ModulePaths } from "./module-paths.js";
import { directoryLimit } from "./resolution-inputs.js";
import type { DirectoryEntries } from "./resolution-lookups.js";
import { FRAME_LIMIT } from "./transport.js";

export interface RequestDirectories {
  paths: ModulePaths;
  /** The directories that the request reports, by their real paths. */
  directories: ReadonlySet<string>;
  /** Those where a new file can win a lookup. */
  lookups: ReadonlySet<string>;
  /** The entries at the start of the request, for the transforms that Vite keeps. */
  kept?: ReadonlyMap<string, DirectoryEntries> | undefined;
}

/**
 * Read the directories of a stylesheet, or of every graph of a bundle, at the end
 * of the request. A lookup directory that changed during the request keeps its
 * first entries, so the next check starts the request again. A plugin can write
 * into a directory in each compile. So a directory of `before`, the ones that
 * changed during the last request, takes its last entries, and no rebuild
 * follows.
 */
export async function settleDirectories(
  requests: readonly RequestDirectories[],
  before: ReadonlySet<string> | undefined,
) {
  const first = new Map<string, DirectoryEntries>();
  const sources = [
    ...requests.map(({ lookups, kept }) => ({ lookups, entries: kept })),
    ...requests.map(({ lookups, paths }) => ({
      lookups,
      entries: paths.lookups.listings,
    })),
  ];
  for (const { lookups, entries } of sources)
    for (const directory of lookups) {
      const listed = entries?.get(directory);
      if (listed && !first.has(directory)) first.set(directory, listed);
    }
  const entries = new Map<string, DirectoryEntries>();
  const changed = new Set<string>();
  let remaining = FRAME_LIMIT / 2;
  for (const directory of [
    ...new Set(requests.flatMap(({ directories }) => [...directories])),
  ].sort()) {
    const pause = cooperativeYield();
    if (pause) await pause;
    let settled = directoryEntries(directory);
    const listed = first.get(directory);
    if (listed && !sameEntries(listed, settled)) {
      changed.add(directory);
      if (!before?.has(directory)) settled = listed;
    }
    remaining -= Buffer.byteLength(JSON.stringify(settled.files));
    if (remaining < 0) throw directoryLimit();
    entries.set(directory, settled);
  }
  return { entries, changed };
}

export function sameEntries(
  first: DirectoryEntries,
  second: DirectoryEntries,
): boolean {
  return JSON.stringify(first) === JSON.stringify(second);
}
