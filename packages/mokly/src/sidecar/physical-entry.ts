import fs from "node:fs";
import type { Dirent } from "node:fs";
import path from "node:path";

import type { PhysicalEntry } from "../generated/sidecar/PhysicalEntry.js";

/** The facts of a directory member that change how esbuild resolves an import. */
export function physicalEntry(
  directory: string,
  entry: Dirent,
  realPath: (file: string) => string,
): PhysicalEntry {
  if (entry.isSymbolicLink()) {
    const file = path.join(directory, entry.name);
    const target = realPath(file);
    const kind = fs.statSync(file).isDirectory() ? "directoryLink" : "link";
    return { name: entry.name, kind, target };
  }
  const kind = entry.isFile()
    ? "file"
    : entry.isDirectory()
      ? "directory"
      : "other";
  return { name: entry.name, kind, target: null };
}

export function sameEntry(a: PhysicalEntry, b: PhysicalEntry): boolean {
  return a.name === b.name && a.kind === b.kind && a.target === b.target;
}
