import path from "node:path";

import type { RemoteError } from "../generated/sidecar/RemoteError.js";

import { fileState } from "./file-states.js";
import { missingImports } from "./missing-imports.js";
import type { ModulePaths } from "./module-paths.js";

export type FailedLookups = NonNullable<RemoteError["lookups"]>;

/** What a failed request read or looked for, by its absolute path. */
interface FailedReads {
  read: Iterable<string>;
  /** The state of each file before its read. The other files give their state now. */
  states?: ReadonlyMap<string, string>;
  /** The files that a read or a lookup did not find. */
  absent?: Iterable<string>;
}

/**
 * The files whose change can repair a failed request, each with its state at the
 * read, or `null` for no file. A file outside the roots of the request has no name,
 * so it is no repair that Serve can watch.
 */
export function failedLookups(
  paths: ModulePaths,
  { read, states, absent = [] }: FailedReads,
): FailedLookups {
  const lookups = new Map<string, string | null>();
  const add = (file: string, state: string | null) => {
    if (!path.isAbsolute(file)) return;
    try {
      const name = paths.name(file);
      if (!lookups.has(name)) lookups.set(name, state);
    } catch {
      // The request keeps its own error.
    }
  };
  for (const file of read)
    add(file, states?.get(file) ?? fileState(file) ?? null);
  for (const [file, state] of missingImports(paths).files) add(file, state);
  const { files, absences, vacancies } = paths.lookups;
  for (const file of files) add(file, fileState(file) ?? null);
  for (const missing of [absent, absences, vacancies])
    for (const file of missing) add(file, null);
  return Object.fromEntries(lookups);
}
