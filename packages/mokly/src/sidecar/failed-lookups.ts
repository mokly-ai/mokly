import path from "node:path";

import type { RemoteError } from "../generated/sidecar/RemoteError.js";

import { fileDigest } from "./file-digests.js";
import { pathState } from "./file-states.js";
import { missingImports } from "./missing-imports.js";
import type { ModulePaths } from "./module-paths.js";
import { limitedFiles } from "./resolution-lookups.js";
import type { StorybookInputs } from "./storybook-inputs.js";

export type FailedLookups = NonNullable<RemoteError["lookups"]>;

/** The bytes of names and states that one failure can send, so its message always fits. */
export const LOOKUPS_LIMIT = 8 * 1024 * 1024;

/** The state of each file, or `null` for a file that is absent or that changed after its read. */
export type ReadStates = ReadonlyMap<string, string | null>;

/** The state of a file that was read and that is gone now. No file has it, so Serve sees the removal. */
const GONE = "gone";

/** The state of a place without a file where Serve limits the rebuilds of a new one. */
const LIMITED = "limited";

/**
 * The state of each file whose read gave a digest, or `null` for an absent file. A file that has
 * other bytes now gets `null` too, so Serve sees that it changed after the read. `gone` gets each
 * file that had bytes at its read and that is absent now.
 */
export async function digestStates(
  digests: Iterable<readonly [string, string | null | undefined]>,
  gone?: Set<string>,
): Promise<Map<string, string | null>> {
  const states = new Map<string, string | null>();
  for (const [file, digest] of digests) {
    const taken = new Map<string, string>();
    const now = digest && (await fileDigest(file, taken).catch(() => digest));
    if (digest && now === null) gone?.add(file);
    states.set(
      file,
      digest === null || now !== digest
        ? null
        : (taken.get(file) ?? pathState(file)),
    );
  }
  return states;
}

const failedReads = new WeakMap<ModulePaths, ReadStates>();

/** Keep the repository files that a failed read of `main.*` used, for `failedLookups`. */
export async function recordFailedReads(
  paths: ModulePaths,
  inputs: StorybookInputs,
): Promise<void> {
  const digests = new Map<string, string | null | undefined>();
  for (const [file, [digest]] of inputs)
    if (paths.repositoryOwned(file)) digests.set(file, digest);
  failedReads.set(paths, await digestStates(digests));
}

/**
 * The files whose change can repair a failed request, each with its state at the read, or `null`
 * for no file. `read` gives the files that the request read and `absent` those that it did not
 * find. `gone` gives the files that left after their read. They come last, so they never take the
 * place of another file in the limit. A file outside the roots of the request has no name, so it is
 * no repair that Serve can watch.
 */
export function failedLookups(
  paths: ModulePaths,
  read: ReadStates,
  absent: Iterable<string> = [],
  gone: ReadonlySet<string> = new Set(),
): FailedLookups {
  const lookups = new Map<string, string | null>();
  let bytes = 0;
  const add = (file: string, state: string | null) => {
    if (!path.isAbsolute(file) || bytes > LOOKUPS_LIMIT) return;
    try {
      const name = paths.name(file);
      if (lookups.has(name)) return;
      lookups.set(name, gone.has(file) ? GONE : state);
      bytes += Buffer.byteLength(JSON.stringify([name, state]));
    } catch {
      // The request keeps its own error.
    }
  };
  for (const [file, state] of read) add(file, state);
  for (const file of absent) add(file, null);
  for (const [file, state] of failedReads.get(paths) ?? []) add(file, state);
  for (const [file, state] of missingImports(paths).files) add(file, state);
  const { files, absences, vacancies } = paths.lookups;
  const limited = limitedFiles([paths.lookups]);
  for (const file of files) add(file, pathState(file));
  for (const missing of [absences, vacancies])
    for (const file of missing) add(file, limited.has(file) ? LIMITED : null);
  for (const file of limited) add(file, LIMITED);
  for (const file of gone) add(file, null);
  return Object.fromEntries(lookups);
}
