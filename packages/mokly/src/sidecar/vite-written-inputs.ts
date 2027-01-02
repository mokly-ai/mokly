import fs from "node:fs";

import type { ModulePaths } from "./module-paths.js";
import { inside } from "./path-scope.js";
import { madeFile, wroteFiles } from "./vite-written-files.js";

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
      made(file),
  );
  const names = [...new Set(files.map((file) => paths.name(file)))].sort();
  return names.length ? { writtenInputs: names } : {};
}

function made(file: string): boolean {
  try {
    return madeFile(fs.realpathSync.native(file));
  } catch {
    return false;
  }
}
