import fs from "node:fs";
import type { Dirent } from "node:fs";
import path from "node:path";

import type { PhysicalEntry } from "../generated/sidecar/PhysicalEntry.js";

import { physicalEntry, sameEntry } from "./physical-entry.js";

const realPath = (file: string) => fs.realpathSync.native(file);

/**
 * A key that is equal for each two names that esbuild cannot tell apart. esbuild
 * lowercases a name with Go, where only these two other letters give an ASCII letter.
 * Every other letter outside ASCII gets one key, so no Unicode table decides a match.
 */
function spelling(name: string): string {
  if (Buffer.byteLength(name) === name.length) return name.toLowerCase();
  return Array.from(name, (letter) =>
    letter === "\u212a"
      ? "k"
      : letter === "\u0130"
        ? "i"
        : letter <= "\u007f"
          ? letter.toLowerCase()
          : "\ufffd",
  ).join("");
}

/** The members of a directory by spelling, in the order of the filesystem. */
function members(directory: string): Map<string, Dirent[]> {
  const found = new Map<string, Dirent[]>();
  const handle = fs.opendirSync(directory);
  try {
    for (let entry = handle.readSync(); entry; entry = handle.readSync()) {
      const key = spelling(entry.name);
      const names = found.get(key);
      if (names) names.push(entry);
      else found.set(key, [entry]);
    }
  } finally {
    handle.closeSync();
  }
  return found;
}

interface Listing {
  directory: string;
  members: Map<string, Dirent[]>;
  used: Map<string, PhysicalEntry[]>;
}

/** Record each entry that esbuild can take for a part of a used path. */
export class PathSpellings {
  private readonly listings = new Map<string, Listing | undefined>();
  private readonly directories = new Map<string, Listing | undefined>();

  /** A path that Mokly cannot list or follow keeps its other observations only. */
  use(file: string): void {
    const parent = path.dirname(file);
    if (parent === file) return;
    const listing = this.listing(parent);
    const key = spelling(path.basename(file));
    const found = listing?.members.get(key);
    if (!listing || !found || listing.used.has(key)) return;
    try {
      listing.used.set(
        key,
        found.map((entry) => physicalEntry(listing.directory, entry, realPath)),
      );
    } catch {
      listing.members.delete(key);
    }
  }

  *entries(): Generator<[string, PhysicalEntry[]]> {
    for (const [directory, listing] of this.directories)
      if (listing?.used.size)
        yield [directory, [...listing.used.values()].flat()];
  }

  private listing(lexical: string): Listing | undefined {
    if (this.listings.has(lexical)) return this.listings.get(lexical);
    let listing: Listing | undefined;
    try {
      const directory = realPath(lexical);
      if (!this.directories.has(directory))
        this.directories.set(directory, {
          directory,
          members: members(directory),
          used: new Map(),
        });
      listing = this.directories.get(directory);
    } catch {
      // esbuild cannot list this directory either, so it has no entry to choose.
    }
    this.listings.set(lexical, listing);
    return listing;
  }
}

/** Whether the same entries still share the spellings of the recorded ones. */
export function currentSpellings(
  directory: string,
  expected: readonly PhysicalEntry[],
): boolean {
  const found = members(directory);
  const keys = new Set(expected.map(({ name }) => spelling(name)));
  const actual = [...keys].flatMap((key) => found.get(key) ?? []);
  return (
    actual.length === expected.length &&
    actual.every((entry, index) =>
      sameEntry(physicalEntry(directory, entry, realPath), expected[index]!),
    ) &&
    realPath(directory) === directory
  );
}
