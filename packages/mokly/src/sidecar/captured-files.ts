import path from "node:path";

import type { PhysicalEntry } from "../generated/sidecar/PhysicalEntry.js";

import { foldedName } from "./folder-candidate-order.js";
import type { PhysicalInputs } from "./physical-inputs.js";

/** A captured file: its own path below real folders, and the real path that it reaches. */
export interface CapturedFile {
  entry: string;
  target: string;
}

interface CapturedMember {
  /** The real path of the folder that holds the entry. */
  directory: string;
  entry: PhysicalEntry;
}

/** esbuild can take any entry whose name differs only in letter case. */
function sole(
  name: string,
  directory: string,
  entries: readonly PhysicalEntry[],
): CapturedMember | null | undefined {
  const [entry, ...others] = entries;
  if (!entry) return null;
  return others.length || entry.name !== name
    ? undefined
    : { directory, entry };
}

/** Read the files of a finished capture from its evidence, not from the filesystem. */
export class CapturedFiles {
  private readonly names = new Map<string, Map<string, PhysicalEntry[]>>();

  constructor(
    private readonly inputs: Pick<
      PhysicalInputs,
      "directories" | "inputs" | "walkedEntries" | "walkedKind"
    >,
  ) {}

  /** The file at a path, `null` for none, or `undefined` when the evidence does not say. */
  file(file: string): CapturedFile | null | undefined {
    const member = this.member(file);
    if (!member) return member;
    const { directory, entry } = member;
    if (entry.kind === "other") return undefined;
    if (entry.kind === "directory" || entry.kind === "directoryLink")
      return null;
    const listed = path.join(directory, entry.name);
    if (entry.kind === "link" && entry.target === null) return null;
    return { entry: listed, target: entry.target ?? listed };
  }

  /** Whether the evidence shows that a path is no folder. */
  noFolder(directory: string): boolean {
    const member = this.member(directory);
    return member === null || member?.entry.kind === "file";
  }

  private member(file: string): CapturedMember | null | undefined {
    const parent = path.dirname(file);
    if (parent === file) return undefined;
    const name = path.basename(file);
    if (this.inputs.directories.has(parent)) {
      const directory = this.inputs.directories.get(parent);
      const names = directory && this.listing(directory);
      return names
        ? sole(name, directory, names.get(foldedName(name)) ?? [])
        : null;
    }
    const walked = this.inputs.walkedEntries(file);
    if (walked) return sole(name, walked.directory, walked.entries);
    if (this.inputs.walkedKind(file) === "absent") return null;
    const folder = this.member(parent);
    return folder === null || folder?.entry.kind === "file" ? null : undefined;
  }

  private listing(directory: string): Map<string, PhysicalEntry[]> | undefined {
    const known = this.names.get(directory);
    if (known) return known;
    const listing = this.inputs.inputs.get(directory);
    if (listing?.kind !== "directory") return undefined;
    const names = new Map<string, PhysicalEntry[]>();
    for (const entry of listing.entries) {
      const name = foldedName(entry.name);
      const same = names.get(name);
      if (same) same.push(entry);
      else names.set(name, [entry]);
    }
    this.names.set(directory, names);
    return names;
  }
}
