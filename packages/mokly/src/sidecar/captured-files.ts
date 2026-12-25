import fs from "node:fs";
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

/** Read the files of a finished capture from its evidence, not from the filesystem. */
export class CapturedFiles {
  private readonly names = new Map<string, Map<string, PhysicalEntry[]>>();

  constructor(
    private readonly inputs: Pick<
      PhysicalInputs,
      "directories" | "inputs" | "walkedKind"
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
    return { entry: listed, target: entry.target ?? listed };
  }

  private member(file: string): CapturedMember | null | undefined {
    const parent = path.dirname(file);
    const name = path.basename(file);
    if (this.inputs.directories.has(parent)) {
      const directory = this.inputs.directories.get(parent);
      const names = directory && this.listing(directory);
      if (!names) return null;
      const [entry, ...others] = names.get(foldedName(name)) ?? [];
      if (!entry) return null;
      return others.length || entry.name !== name
        ? undefined
        : { directory, entry };
    }
    const kind = this.inputs.walkedKind(file);
    if (kind === "absent") return null;
    if (kind === "file" || kind === "directory")
      try {
        const directory = fs.realpathSync.native(parent);
        return { directory, entry: { name, kind, target: null } };
      } catch {
        return undefined;
      }
    if (parent === file) return undefined;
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
