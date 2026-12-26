import { createHash } from "node:crypto";
import fs from "node:fs";

import type { PhysicalEntry } from "../generated/sidecar/PhysicalEntry.js";
import type { PhysicalInput } from "../generated/sidecar/PhysicalInput.js";
import type { ReuseEvidence } from "../generated/sidecar/ReuseEvidence.js";

import type { CaptureDurability } from "./capture-durability.js";
import { captureKind } from "./capture-kind.js";
import type { CaptureKind } from "./capture-kind.js";
import { missingFile } from "./file-digests.js";
import { currentSpellings } from "./path-spellings.js";
import { ambiguousLink, physicalEntry, sameEntry } from "./physical-entry.js";

export const EVIDENCE_LIMIT = 8 * 1024 * 1024;
const METADATA_FILE_LIMIT = 1024 * 1024;

export interface CapturedMetadata {
  input: PhysicalInput;
  bytes?: Buffer;
}

export type FilePathProbe =
  { kind: "file"; path: string } | { kind: "absent" } | { kind: "other" };

/** Marked edits keep only file observations alongside their live checks. */
export function markedEvidence(evidence: ReuseEvidence): boolean {
  return (
    evidence.uncaptured === "serveEdit" &&
    !evidence.complete &&
    !evidence.durable &&
    Object.values(evidence.inputs).every((value) =>
      ["file", "filePath", "absent", "noFile", "link"].includes(value.kind),
    )
  );
}

/** Protected filesystem primitives of the one PhysicalInputs owner. */
export class PhysicalInputReader {
  complete = true;
  protected metadataBytes = 0;
  protected readonly pathKinds = new Map<string, CaptureKind | undefined>();

  constructor(protected readonly durability?: CaptureDurability) {
    durability?.sharePaths(this.pathKinds);
  }

  private kind(file: string, known?: CaptureKind): CaptureKind {
    return known && known !== "link"
      ? known
      : captureKind(fs.statSync(file, { throwIfNoEntry: false }));
  }

  protected readMetadata(file: string, known?: CaptureKind): CapturedMetadata {
    let handle;
    try {
      const kind = this.kind(file, known);
      if (kind === "absent" || kind === "directory")
        return { input: this.withoutFile(file, known) };
      handle = fs.openSync(file, "r");
    } catch (error) {
      if (missingFile(error)) return { input: this.withoutFile(file, known) };
      throw error;
    }
    try {
      const metadata = fs.fstatSync(handle, { bigint: true });
      if (
        !metadata.isFile() ||
        metadata.size > BigInt(METADATA_FILE_LIMIT) ||
        BigInt(this.metadataBytes) + metadata.size > BigInt(EVIDENCE_LIMIT)
      )
        throw new Error("metadata evidence limit");
      this.durability?.observe(file, metadata, true, true);
      const size = Number(metadata.size);
      this.metadataBytes += size;
      const bytes = Buffer.alloc(size);
      let length = 0;
      while (length < bytes.length) {
        const read = fs.readSync(
          handle,
          bytes,
          length,
          bytes.length - length,
          null,
        );
        if (!read) break;
        length += read;
      }
      if (
        length !== bytes.length ||
        fs.fstatSync(handle, { bigint: true }).size !== BigInt(bytes.length)
      )
        throw new Error("metadata changed during capture");
      return {
        input: {
          kind: "file",
          digest: createHash("sha256").update(bytes).digest("hex"),
        },
        bytes,
      };
    } finally {
      fs.closeSync(handle);
    }
  }

  /** A path without a file is absent, or its entry is a folder or a link that esbuild skips. */
  protected withoutFile(file: string, known?: CaptureKind): PhysicalInput {
    if (known) return { kind: known === "absent" ? "absent" : "noFile" };
    try {
      const entry = fs.lstatSync(file, { throwIfNoEntry: false });
      return { kind: entry ? "noFile" : "absent" };
    } catch (error) {
      if (missingFile(error)) return { kind: "absent" };
      throw error;
    }
  }

  protected realPath(file: string): string {
    this.durability?.path(file);
    return fs.realpathSync.native(file);
  }

  protected readDirectoryPath(
    file: string,
    known?: CaptureKind,
  ): string | undefined {
    return this.kind(file, known) === "directory"
      ? this.realPath(file)
      : undefined;
  }

  protected readFilePath(file: string, known?: CaptureKind): FilePathProbe {
    try {
      const kind = this.kind(file, known);
      if (kind === "absent") return { kind: "absent" };
      return kind === "file"
        ? { kind: "file", path: this.realPath(file) }
        : { kind: "other" };
    } catch (error) {
      if (missingFile(error)) return { kind: "absent" };
      throw error;
    }
  }

  protected linkTarget(file: string): string | undefined {
    try {
      const stat = fs.lstatSync(file, {
        bigint: true,
        throwIfNoEntry: false,
      });
      this.pathKinds.set(file, captureKind(stat));
      if (!stat) return undefined;
      if (stat.isDirectory()) this.durability?.observe(file, stat, false);
      if (stat.isSymbolicLink()) {
        this.durability?.target(file);
        return this.realPath(file);
      }
    } catch (error) {
      if (!missingFile(error)) throw error;
      if (this.pathKinds.get(file) === undefined)
        this.pathKinds.set(file, "absent");
    }
    return undefined;
  }

  protected readDirectory(
    directory: string,
    limit: number,
    entryLimit = Infinity,
    known?: CaptureKind,
  ): PhysicalInput | undefined {
    const entries: PhysicalEntry[] = [];
    let bytes = Buffer.byteLength(
      JSON.stringify({ kind: "directory", entries }),
    );
    let handle;
    try {
      const kind = this.kind(directory, known);
      if (kind === "absent" && known === "absent") return { kind: "absent" };
      if (kind !== "absent" && kind !== "directory") return undefined;
      if (kind === "directory") handle = fs.opendirSync(directory);
    } catch (error) {
      if (!missingFile(error)) throw error;
    }
    if (!handle) {
      try {
        return fs.lstatSync(directory, { throwIfNoEntry: false })
          ? undefined
          : { kind: "absent" };
      } catch (error) {
        if (missingFile(error)) return { kind: "absent" };
        throw error;
      }
    }
    try {
      for (let entry = handle.readSync(); entry; entry = handle.readSync()) {
        if (entries.length >= entryLimit)
          throw new Error("directory membership changed");
        const value = physicalEntry(directory, entry, (file) =>
          this.realPath(file),
        );
        bytes +=
          Buffer.byteLength(JSON.stringify(value)) + (entries.length ? 1 : 0);
        if (bytes > limit) throw new Error("directory evidence limit");
        entries.push(value);
      }
    } finally {
      handle.closeSync();
    }
    entries.sort((a, b) =>
      Buffer.compare(Buffer.from(a.name), Buffer.from(b.name)),
    );
    if (ambiguousLink(entries)) throw new Error("directory order");
    return { kind: "directory", entries };
  }

  /** A check allocates at most its recorded directory bytes and bounded metadata. */
  current(evidence: ReuseEvidence): boolean {
    return evidence.complete && this.entriesCurrent(evidence);
  }

  markedCurrent(evidence: ReuseEvidence): boolean {
    return markedEvidence(evidence) && this.entriesCurrent(evidence);
  }

  private entriesCurrent(evidence: ReuseEvidence): boolean {
    try {
      return Object.entries(evidence.inputs).every(([file, expected]) => {
        switch (expected.kind) {
          case "filePath": {
            const actual = this.readFilePath(file);
            return actual.kind === "file" && actual.path === file;
          }
          case "absent":
            try {
              return (
                fs.lstatSync(file, { throwIfNoEntry: false }) === undefined
              );
            } catch (error) {
              return missingFile(error);
            }
          case "noFile":
            return noFile(file);
          case "file": {
            if (this.realPath(file) !== file) return false;
            const actual = this.readMetadata(file).input;
            return actual.kind === "file" && actual.digest === expected.digest;
          }
          case "link":
            if (expected.target === file) return skippedLink(file);
            return (
              fs.lstatSync(file).isSymbolicLink() &&
              this.realPath(file) === expected.target
            );
          case "spellings":
            return currentSpellings(file, expected.entries);
          case "directory": {
            const actual = this.readDirectory(
              file,
              Buffer.byteLength(JSON.stringify(expected)),
              expected.entries.length,
            );
            return (
              actual?.kind === "directory" &&
              actual.entries.length === expected.entries.length &&
              actual.entries.every((entry, index) =>
                sameEntry(entry, expected.entries[index]!),
              ) &&
              this.realPath(file) === file
            );
          }
        }
      });
    } catch {
      return false;
    }
  }
}

/** A link that esbuild does not select as a file, because it reaches a folder or nothing. */
export function skippedLink(file: string): boolean {
  return fs.lstatSync(file).isSymbolicLink() && noFile(file);
}

/** A path that esbuild does not select as a file, because it reaches a folder or nothing. */
function noFile(file: string): boolean {
  try {
    return fs.statSync(file).isDirectory();
  } catch (error) {
    if (!missingFile(error)) throw error;
    return true;
  }
}

/** Each check owns fresh bounded reads without capture caches. */
export function currentEvidence(evidence: ReuseEvidence): boolean {
  return new PhysicalInputReader().current(evidence);
}
