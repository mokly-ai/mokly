import fs from "node:fs";
import type { Dirent } from "node:fs";
import path from "node:path";

import type { PhysicalEntry } from "../generated/sidecar/PhysicalEntry.js";

import { missingFile } from "./file-digests.js";
import { foldedName } from "./folder-candidate-order.js";

/** The facts of a directory member that change how esbuild resolves an import. */
export function physicalEntry(
  directory: string,
  entry: Dirent,
  realPath: (file: string) => string,
): PhysicalEntry {
  if (entry.isSymbolicLink()) {
    const file = path.join(directory, entry.name);
    try {
      const target = realPath(file);
      const kind = fs.statSync(file).isDirectory() ? "directoryLink" : "link";
      return { name: entry.name, kind, target };
    } catch (error) {
      if (!missingFile(error)) throw error;
      // A link that reaches nothing keeps its place, without a target.
      return { name: entry.name, kind: "link", target: null };
    }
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

/**
 * Whether a link that reaches nothing shares its folded name with another member. The order of the
 * filesystem then decides which one esbuild finds, and a sorted listing does not keep it.
 */
export function ambiguousLink(entries: PhysicalEntry[]): boolean {
  const names = entries.map((entry) => foldedName(entry.name));
  return entries.some(
    ({ kind, target }, index) =>
      kind === "link" &&
      target === null &&
      names.indexOf(names[index]!) !== names.lastIndexOf(names[index]!),
  );
}

/** A link that reaches a folder. A check that follows the link cannot see that a file replaces it. */
export function folderLink(file: string): boolean {
  const options = { throwIfNoEntry: false } as const;
  return (
    !!fs.lstatSync(file, options)?.isSymbolicLink() &&
    !!fs.statSync(file, options)?.isDirectory()
  );
}
