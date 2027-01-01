import path from "node:path";

import { cooperativeYield } from "./cooperative-yield.js";
import { directoryEntries } from "./lookup-places.js";
import { lookupWinners } from "./lookup-winners.js";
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

/** The lookup directories at the end of a request. */
interface SettledDirectories {
  readonly entries: ReadonlyMap<string, DirectoryEntries>;
  /** Each directory that changed, by its logical name, and whether a winner appeared there. */
  readonly changed: Record<string, boolean>;
  /** The winners that the entries leave out. The next lookup must find them. */
  readonly winners: readonly string[];
}

/**
 * Read the directories of a stylesheet, or of every graph of a bundle, at the end
 * of the request. A lookup directory that changed during the request keeps its
 * first entries, so the next check starts the request again. A plugin can write
 * into a directory in each compile. So a directory that also changed during the
 * last equal request, as `writes` tells, takes its last entries, and no rebuild
 * follows. A winner, which is a new file that a lookup of the request tries, still
 * starts one: the entries leave it out, unless a winner also appeared during the
 * last equal request.
 */
export async function settleDirectories(
  requests: readonly RequestDirectories[],
  writes: RequestWrites | undefined,
): Promise<SettledDirectories> {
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
  const changed = new Map<string, boolean>();
  const winners: string[] = [];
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
      const added = settled.files.filter((file) => !before.has(file));
      const won = new Set(
        requests.flatMap(({ paths }) => lookupWinners(paths, directory, added)),
      );
      const name = requests[0]!.paths.metadataName(directory);
      const repeated = writes?.directoryChange(name);
      changed.set(name, won.size > 0);
      if (repeated === undefined) settled = listed;
      else if (!repeated && won.size) {
        const files = settled.files.filter((file) => !won.has(file));
        settled = { ...settled, files };
        for (const file of won) winners.push(path.join(directory, file));
      }
    }
    remaining -= Buffer.byteLength(JSON.stringify(settled.files));
    if (remaining < 0) throw directoryLimit();
    entries.set(directory, settled);
  }
  return { entries, changed: Object.fromEntries(changed), winners };
}

export function sameEntries(
  first: DirectoryEntries,
  second: DirectoryEntries,
): boolean {
  return JSON.stringify(first) === JSON.stringify(second);
}
