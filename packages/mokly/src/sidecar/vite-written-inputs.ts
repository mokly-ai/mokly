import fs from "node:fs";

import type { ModulePaths } from "./module-paths.js";
import { inside } from "./path-scope.js";
import { wroteFile, wroteFiles } from "./vite-written-files.js";

/** Name the files of this side that this process wrote and that a stylesheet uses. */
export function writtenInputs(
  paths: ModulePaths,
  dependencies: ReadonlyMap<string, unknown>,
  metadata: Record<string, unknown>,
): { writtenInputs?: string[] } {
  if (!wroteFiles()) return {};
  const files = [...dependencies.keys(), ...Object.keys(metadata)].filter(
    (file) =>
      inside(paths.sourceRoot, file) &&
      paths.repositoryOwned(file) &&
      wrote(file),
  );
  const names = [...new Set(files.map((file) => paths.name(file)))].sort();
  return names.length ? { writtenInputs: names } : {};
}

function wrote(file: string): boolean {
  try {
    return wroteFile(fs.realpathSync.native(file));
  } catch {
    return false;
  }
}
