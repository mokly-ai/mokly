import path from "node:path";

import type { ImportKind } from "esbuild";

import type { PhysicalInput } from "../generated/sidecar/PhysicalInput.js";
import type { ReuseEvidence } from "../generated/sidecar/ReuseEvidence.js";

import type { CaptureDurability } from "./capture-durability.js";
import type { CaptureKind } from "./capture-kind.js";
import { MetadataInputs } from "./metadata-inputs.js";
import type { PackageJson } from "./package-json.js";
import type { PathSpellings, UsedEntries } from "./path-spellings.js";
import { folderLink } from "./physical-entry.js";
import type { PhysicalInputObserver } from "./physical-input-observer.js";
import { EVIDENCE_LIMIT, currentEvidence } from "./physical-input-reader.js";
import type { CapturedMetadata } from "./physical-input-reader.js";
import { PhysicalPathInputs } from "./physical-path-inputs.js";

/** Whether a value holds the earlier value of the same path and more. */
function narrower(previous: PhysicalInput, value: PhysicalInput): boolean {
  return (
    (previous.kind === "filePath" && value.kind === "file") ||
    (previous.kind === "noFile" &&
      ["absent", "directory", "spellings"].includes(value.kind))
  );
}

/** Filesystem observations, metadata parsing, request retention, and every byte bound have one owner. */
export class PhysicalInputs extends PhysicalPathInputs {
  readonly inputs = new Map<string, PhysicalInput>();
  readonly identityInputs = new Map<string, string | null>();
  private bytes = Buffer.byteLength(
    JSON.stringify({ complete: false, durable: false, inputs: {} }),
  );
  private requestBytes = 0;
  private pending = Promise.resolve();
  private readonly requests = new Map<string, Promise<void>>();
  /** The real path of each listed directory, or nothing when the path is no directory. */
  readonly directories = new Map<string, string | undefined>();
  private readonly files = new Map<string, CapturedMetadata>();
  private readonly observedFiles = new Set<string>();
  private readonly metadata = new MetadataInputs(this);

  /** Only the evidence of a captured compilation records `spellings`. */
  constructor(
    durability?: CaptureDurability,
    observer?: PhysicalInputObserver,
    private readonly spellings?: PathSpellings,
  ) {
    super(durability, observer);
  }

  get usage() {
    return {
      evidenceBytes: this.bytes,
      metadataBytes: this.metadataBytes,
      visitedPathBytes: this.visitedPathBytes,
      requestBytes: this.requestBytes,
    };
  }

  /** Duplicates share their own observation before they can join the capture queue. */
  request(
    name: string,
    directory: string,
    kind: ImportKind,
    capture: () => void,
  ): Promise<void> {
    if (!this.complete) return Promise.resolve();
    if (
      Buffer.byteLength(name) + Buffer.byteLength(directory) >
      EVIDENCE_LIMIT
    ) {
      this.complete = false;
      return Promise.resolve();
    }
    const key = JSON.stringify([name, directory, kind]);
    const existing = this.requests.get(key);
    if (existing) return existing;
    const bytes = Buffer.byteLength(key);
    if (this.requestBytes + bytes > EVIDENCE_LIMIT) {
      this.complete = false;
      return Promise.resolve();
    }
    this.requestBytes += bytes;
    const result = this.pending.then(() => {
      if (!this.complete) return;
      try {
        capture();
      } catch {
        this.complete = false;
      }
    });
    this.requests.set(key, result);
    this.pending = result;
    return result;
  }

  /** A whole listing of the parent already holds each spelling of a path. */
  protected override pathLinks(file: string): void {
    const known = this.pathKinds.has(file);
    super.pathLinks(file);
    if (!known && !this.directories.has(path.dirname(file)))
      this.spellings?.use(file);
  }

  protected override save(file: string, value: PhysicalInput): void {
    const previous = this.inputs.get(file);
    if (!this.complete || (previous && !narrower(previous, value))) return;
    const bytes =
      Buffer.byteLength(JSON.stringify([file, value])) +
      1 -
      (previous ? Buffer.byteLength(JSON.stringify([file, previous])) + 1 : 0);
    if (this.bytes + bytes > EVIDENCE_LIMIT) {
      this.complete = false;
      return;
    }
    this.bytes += bytes;
    this.inputs.set(file, value);
  }

  file(file: string, identity = false): PhysicalInput | undefined {
    const value = this.captureFile(file)?.input;
    if (identity && value)
      this.identityInputs.set(
        file,
        value.kind === "file" ? value.digest : null,
      );
    return value;
  }

  private captureFile(file: string): CapturedMetadata | undefined {
    if (!this.complete) return undefined;
    const existing = this.files.get(file);
    if (existing && this.observedFiles.has(file)) return existing;
    try {
      this.pathLinks(file);
      if (!this.complete) return undefined;
      const value = this.inspectMetadata(file);
      if (!value) return undefined;
      this.save(
        value.input.kind === "file" ? this.realPath(file) : file,
        value.input,
      );
      this.observedFiles.add(file);
      if (value.bytes) this.observer?.metadata(file, value.bytes);
      return value;
    } catch {
      this.complete = false;
      return undefined;
    }
  }

  json(file: string, identity = false): Record<string, unknown> | undefined {
    return this.metadata.json(file, identity);
  }

  packageKnown(file: string, current = false, allowNonObject = false): boolean {
    return this.metadata.known(file, current, allowNonObject);
  }

  packageJson(
    file: string,
    observe = true,
    current = false,
    allowNonObject = false,
  ): PackageJson | undefined {
    return this.metadata.package(file, observe, current, allowNonObject);
  }

  /** Pin metadata without publishing an observation for an unrelated resolution. */
  inspectMetadata(file: string): CapturedMetadata | undefined {
    const existing = this.files.get(file);
    if (existing) return existing;
    const value = this.freshMetadata(file);
    if (value) this.files.set(file, value);
    return value;
  }

  /** Fresh verification and classification reads use the same aggregate metadata allowance. */
  freshMetadata(file: string): CapturedMetadata | undefined {
    if (!this.complete) return undefined;
    try {
      this.inspectPath(file);
      const value = this.readMetadata(file, this.pathKinds.get(file));
      // The live checks of a Serve edit do not see a file that replaces the link.
      if (!this.spellings && value.input.kind === "noFile" && folderLink(file))
        throw new Error("folder link without its entry");
      return value;
    } catch {
      this.complete = false;
      return undefined;
    }
  }

  directory(directory: string): void {
    if (!this.complete || this.directories.has(directory)) return;
    this.directories.set(directory, undefined);
    try {
      this.pathLinks(directory);
      if (!this.complete) return;
      const value = this.readDirectory(
        directory,
        EVIDENCE_LIMIT - this.bytes,
        Infinity,
        this.pathKinds.get(directory),
      );
      if (value) {
        const canonical =
          value.kind === "absent" ? directory : this.realPath(directory);
        this.save(canonical, value);
        this.directories.set(directory, canonical);
        if (value.kind === "directory")
          this.observer?.directory(directory, canonical);
      }
    } catch {
      this.complete = false;
    }
  }

  candidate(base: string): void {
    this.directory(path.dirname(base));
    this.directory(base);
  }

  /** What the walk of the lookups found at a path, without a new read. */
  walkedKind(file: string): CaptureKind | undefined {
    return this.pathKinds.get(file);
  }

  /** The entries that share the name of a walked path, without a new read. */
  walkedEntries(file: string): UsedEntries | undefined {
    return this.spellings?.used(file);
  }

  /** The entries of a name in the order of the filesystem. A whole listing has another order. */
  sharedEntries(file: string): UsedEntries | undefined {
    this.spellings?.use(file);
    return this.walkedEntries(file);
  }

  /** The manifest in the evidence, `null` for none, or `undefined` for a path that the capture did not read. */
  capturedPackage(file: string): PackageJson | null | undefined {
    if (!this.files.has(file)) return undefined;
    return this.packageJson(file, false, false, true) ?? null;
  }

  async finish(): Promise<ReuseEvidence> {
    await this.pending;
    for (const [directory, entries] of this.spellings?.entries() ?? [])
      this.save(directory, { kind: "spellings", entries });
    const value = {
      complete: this.complete,
      durable: false,
      inputs: Object.fromEntries(
        [...this.inputs].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)),
      ),
    };
    value.complete = currentEvidence(value);
    value.durable = this.durability?.finish() ?? false;
    return value;
  }
}
