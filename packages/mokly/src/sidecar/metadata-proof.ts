import fs from "node:fs";
import path from "node:path";

import { CapturePaths } from "./capture-paths.js";
import {
  captureRuntime,
  captureSnapshot,
  mature,
  sameCaptureStat,
} from "./capture-runtime.js";
import type { CaptureRuntime, CaptureStat } from "./capture-runtime.js";
import { missingFile } from "./file-digests.js";

export interface MetadataFact {
  file: string;
  regular: boolean;
}

export const metadataRuntime: CaptureRuntime = { ...captureRuntime };
const BYTE_LIMIT = 8 * 1024 * 1024;
const LINK_LIMIT = 40;

/** Only metadata used by accepted native edges enters this request-local proof. */
export class MetadataProof {
  private readonly facts = new Map<string, boolean>();
  private bytes = 0;
  private complete = true;

  constructor(
    private readonly started: bigint,
    private readonly runtime: CaptureRuntime = metadataRuntime,
  ) {}

  use(facts: Iterable<MetadataFact>): void {
    for (const { file, regular } of facts) {
      const previous = this.facts.get(file);
      if (previous !== undefined) {
        if (previous !== regular) this.complete = false;
        continue;
      }
      this.bytes += Buffer.byteLength(file) + 1;
      if (this.bytes > BYTE_LIMIT) {
        this.complete = false;
        return;
      }
      this.facts.set(file, regular);
    }
  }

  /** Use a path that can be absent. Its highest absent path shows that it stayed absent. */
  usePath(file: string): void {
    let absent: string | undefined;
    for (let current = file; ; current = path.dirname(current))
      try {
        const regular = this.runtime.stat(current).isFile();
        this.use([
          absent === undefined
            ? { file: current, regular }
            : { file: absent, regular: false },
        ]);
        return;
      } catch (error) {
        if (!missingFile(error) || absent === current) throw error;
        absent = current;
      }
  }

  /**
   * Use a path that esbuild skips: a folder, or a link that reaches nothing. The folder of each such
   * link and the nearest folder of its target show that both stayed the same.
   */
  useSkipped(file: string): void {
    for (let links = 0; links < LINK_LIMIT; links += 1) {
      try {
        this.runtime.stat(file);
        return this.usePath(file);
      } catch (error) {
        if (!missingFile(error)) throw error;
      }
      try {
        if (!this.runtime.lstat(file).isSymbolicLink())
          return this.usePath(file);
      } catch (error) {
        if (!missingFile(error)) throw error;
        return this.usePath(file);
      }
      const directory = path.dirname(file);
      this.usePath(directory);
      file = path.resolve(
        fs.realpathSync.native(directory),
        this.runtime.readlink(file),
      );
    }
    this.complete = false;
  }

  /** Run after the last scope read; age proves stability without precompile pairs. */
  current(): boolean {
    if (!this.complete) return false;
    const links = new Map<string, CaptureStat>();
    const runtime: CaptureRuntime = {
      ...this.runtime,
      lstat: (file) => {
        const stat = this.runtime.lstat(file);
        if (stat.isSymbolicLink()) {
          if (!mature(stat, this.started))
            throw new Error("young metadata link");
          links.set(file, stat);
        }
        return stat;
      },
      readlink: (file) => {
        const target = this.runtime.readlink(file);
        const before = links.get(file);
        const after = this.runtime.lstat(file);
        if (!before || !sameCaptureStat(before, after, false))
          throw new Error("metadata link changed while reading");
        return target;
      },
    };
    const paths: CapturePaths = new CapturePaths(
      runtime,
      (file, stat) =>
        mature(
          captureSnapshot(this.runtime, file, stat, false, false),
          this.started,
        ),
      (bytes) => this.bytes + paths.bytes + bytes <= BYTE_LIMIT,
    );
    try {
      for (const [file, regular] of this.facts) {
        if (!paths.walk(path.dirname(file))) return false;
        let stat: CaptureStat;
        try {
          stat = this.runtime.stat(file);
        } catch (error) {
          if (!regular && missingFile(error)) {
            try {
              this.runtime.lstat(file);
            } catch (lexical) {
              if (missingFile(lexical)) continue;
            }
          }
          return false;
        }
        if (stat.isFile() !== regular || !paths.walk(file)) return false;
        if (regular) {
          stat = captureSnapshot(this.runtime, file, stat, true, true);
          if (!mature(stat, this.started)) return false;
        } else if (!stat.isDirectory()) return false;
      }
      return true;
    } catch {
      return false;
    }
  }
}
