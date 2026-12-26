import fs from "node:fs";
import type { Dirent } from "node:fs";
import path from "node:path";

import type { PhysicalEntry } from "../generated/sidecar/PhysicalEntry.js";

import { missingFile } from "./file-digests.js";
import { foldedName } from "./folder-candidate-order.js";
import { physicalEntry, sameEntry } from "./physical-entry.js";

const realPath = (file: string) => fs.realpathSync.native(file);

/** A link that reaches nothing keeps its place among the spellings, without a target. */
function member(directory: string, entry: Dirent): PhysicalEntry {
  try {
    return physicalEntry(directory, entry, realPath);
  } catch (error) {
    if (!entry.isSymbolicLink()) throw error;
    return { name: entry.name, kind: "link", target: null };
  }
}

/** The members of a directory in the order of the filesystem. */
function* members(directory: string): Generator<Dirent> {
  const handle = fs.opendirSync(directory);
  try {
    for (let entry = handle.readSync(); entry; entry = handle.readSync())
      yield entry;
  } finally {
    handle.closeSync();
  }
}

/** Entries of one name, with the real path of their folder. */
export interface UsedEntries {
  directory: string;
  entries: readonly PhysicalEntry[];
}

interface Listing {
  directory: string;
  /** Absent for a directory that this user cannot list. */
  members?: Map<string, Dirent[]>;
  used: Map<string, PhysicalEntry[]>;
}

/** Record each entry that esbuild can take for a part of a used path. */
export class PathSpellings {
  private readonly listings = new Map<string, Listing | undefined>();
  private readonly directories = new Map<string, Listing | undefined>();

  use(file: string): void {
    const parent = path.dirname(file);
    if (parent === file) return;
    const listing = this.listing(parent);
    const key = foldedName(path.basename(file));
    const found = listing?.members?.get(key);
    if (listing && found && !listing.used.has(key))
      listing.used.set(
        key,
        found.map((entry) => member(listing.directory, entry)),
      );
  }

  /** The recorded entries that share the name of a used path. */
  used(file: string): UsedEntries | undefined {
    const listing = this.listings.get(path.dirname(file));
    const entries = listing?.used.get(foldedName(path.basename(file)));
    return listing && entries && { directory: listing.directory, entries };
  }

  /** A directory that cannot be listed gives no entry. */
  *entries(): Generator<[string, PhysicalEntry[]]> {
    for (const [directory, listing] of this.directories)
      if (listing && (listing.used.size || !listing.members))
        yield [directory, [...listing.used.values()].flat()];
  }

  private listing(lexical: string): Listing | undefined {
    if (this.listings.has(lexical)) return this.listings.get(lexical);
    let listing: Listing | undefined;
    try {
      const directory = realPath(lexical);
      listing = this.directories.get(directory) ?? this.read(directory);
      this.directories.set(directory, listing);
    } catch (error) {
      if (!missingFile(error)) throw error;
    }
    this.listings.set(lexical, listing);
    return listing;
  }

  private read(directory: string): Listing {
    const found = new Map<string, Dirent[]>();
    const listing = { directory, used: new Map() };
    try {
      for (const entry of members(directory)) {
        const key = foldedName(entry.name);
        const names = found.get(key);
        if (names) names.push(entry);
        else found.set(key, [entry]);
      }
    } catch (error) {
      if (missingFile(error)) throw error;
      return listing;
    }
    return { ...listing, members: found };
  }
}

/** Whether the same entries still share the spellings of the recorded ones. */
export function currentSpellings(
  directory: string,
  expected: readonly PhysicalEntry[],
): boolean {
  if (realPath(directory) !== directory) return false;
  const saved = new Map<string, PhysicalEntry[]>();
  for (const entry of expected) {
    const key = foldedName(entry.name);
    const entries = saved.get(key);
    if (entries) entries.push(entry);
    else saved.set(key, [entry]);
  }
  try {
    for (const entry of members(directory)) {
      const entries = saved.get(foldedName(entry.name));
      if (!entries) continue;
      const next = entries.shift();
      if (!next || !sameEntry(member(directory, entry), next)) return false;
    }
  } catch (error) {
    if (missingFile(error)) throw error;
    return !expected.length;
  }
  return (
    expected.length > 0 && [...saved.values()].every((left) => !left.length)
  );
}
