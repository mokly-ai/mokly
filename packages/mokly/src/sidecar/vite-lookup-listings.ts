import { cooperativeYield } from "./cooperative-yield.js";
import { directoryEntries, winsLookup } from "./lookup-places.js";
import type { ModulePaths } from "./module-paths.js";
import { directoryLimit } from "./resolution-inputs.js";
import type { DirectoryEntries } from "./resolution-lookups.js";
import { FRAME_LIMIT } from "./transport.js";
import type { RequestWrites } from "./vite-request-writes.js";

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
 * into a directory in each compile. So a directory that also changed during the
 * last equal request, as `writes` tells, takes its last entries, and no rebuild
 * follows. A file that can win a lookup still starts one: the entries leave it out,
 * unless such a file also appeared during the last equal request. `changed` gives
 * the directories that changed, and whether such a file appeared there.
 */
export async function settleDirectories(
  requests: readonly RequestDirectories[],
  writes: RequestWrites | undefined,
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
  const changed: Record<string, boolean> = {};
  let remaining = FRAME_LIMIT / 2;
  for (const directory of [
    ...new Set(requests.flatMap(({ directories }) => [...directories])),
  ].sort()) {
    const pause = cooperativeYield();
    if (pause) await pause;
    let settled = directoryEntries(directory);
    const listed = first.get(directory);
    if (listed && !sameEntries(listed, settled)) {
      const before = new Set(listed.files);
      const winners = new Set(
        settled.files.filter(
          (file) =>
            !before.has(file) &&
            requests.some(({ paths }) => winsLookup(paths, directory, file)),
        ),
      );
      const name = requests[0]!.paths.metadataName(directory);
      const repeated = writes?.directoryChange(name);
      changed[name] = winners.size > 0;
      if (repeated === undefined) settled = listed;
      else if (!repeated && winners.size)
        settled = {
          ...settled,
          files: settled.files.filter((file) => !winners.has(file)),
        };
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
