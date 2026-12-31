import fs from "node:fs";

import { statState } from "./file-states.js";
import { EsbuildTransforms } from "./source-transform.js";

interface SourceState {
  state: string;
  changed: bigint;
}

function readLater(file: string): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    fs.readFile(file, (error, bytes) => {
      if (error) {
        Error.captureStackTrace(error);
        reject(error);
      } else resolve(bytes);
    });
  });
}

/** The bytes and edits shared by the attempts of one compile request. */
export class CompileSources {
  readonly reads = new Map<string, Uint8Array>();
  readonly states = new Map<string, string>();
  readonly transforms: EsbuildTransforms;
  bytes = 0;
  private readonly versions = new Map<string, SourceState>();
  private readonly pending = new Map<string, Promise<Uint8Array>>();

  constructor(
    private readonly previous?: CompileSources,
    private readonly recordVersions = false,
  ) {
    this.transforms = previous?.transforms ?? new EsbuildTransforms();
  }

  async read(file: string, recordState = false): Promise<Uint8Array> {
    let contents = this.reads.get(file);
    if (!contents) {
      const pending = this.pending.get(file);
      if (pending) contents = await pending;
      else {
        try {
          contents = this.keep(file, this.readOpened(file));
        } catch {
          const read = readLater(file).then((bytes) => this.keep(file, bytes));
          this.pending.set(file, read);
          try {
            contents = await read;
          } finally {
            this.pending.delete(file);
          }
        }
      }
    }
    const version = this.versions.get(file);
    if (recordState && version) this.states.set(file, version.state);
    return contents;
  }

  private keep(file: string, bytes: Uint8Array): Uint8Array {
    this.bytes += bytes.byteLength;
    this.reads.set(file, bytes);
    return bytes;
  }

  private readOpened(file: string): Uint8Array {
    const old = this.previous?.versions.get(file);
    if (!old && !this.recordVersions) return fs.readFileSync(file);
    const handle = fs.openSync(
      file,
      fs.constants.O_RDONLY | fs.constants.O_NONBLOCK,
    );
    try {
      const stat = fs.fstatSync(handle, { bigint: true });
      const state = statState(stat);
      const shared =
        old && old.state === state && old.changed === stat.ctimeNs
          ? this.previous?.reads.get(file)
          : undefined;
      const bytes = shared ?? fs.readFileSync(handle);
      if (state !== undefined)
        this.versions.set(file, { state, changed: stat.ctimeNs });
      return bytes;
    } finally {
      fs.closeSync(handle);
    }
  }
}
