import fs from "node:fs";

import { fileDigest } from "./file-digests.js";
import type { ModulePaths } from "./module-paths.js";
import { inside } from "./path-scope.js";
import { mappedSide } from "./vite-node-files.js";
import { madeFile, wroteFiles } from "./vite-written-files.js";

/**
 * Name the files of a base that this process wrote and that a stylesheet uses. The digest of
 * each use must be that of the written text, because another process can write before this one.
 */
export async function writtenInputs(
  paths: ModulePaths,
  uses: Iterable<[file: string, digest: string | null]>,
): Promise<{ writtenInputs?: string[] }> {
  if (!mappedSide(paths) || !wroteFiles()) return {};
  const names = new Set<string>();
  for (const [file, digest] of uses)
    if (
      inside(paths.sourceRoot, file) &&
      paths.repositoryOwned(file) &&
      (await wroteDigest(file, digest))
    )
      names.add(paths.name(file));
  return names.size ? { writtenInputs: [...names].sort() } : {};
}

/** Whether this process wrote the text with this digest that `file` has now. */
export async function wroteDigest(
  file: string,
  digest: string | null,
): Promise<boolean> {
  try {
    const real = fs.realpathSync.native(file);
    return madeFile(real) && (await fileDigest(real)) === digest;
  } catch {
    return false;
  }
}
