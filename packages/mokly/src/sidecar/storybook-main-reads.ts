import fs from "node:fs";
import path from "node:path";

import type { MainLoad } from "../generated/sidecar/MainLoad.js";
import type { WrittenFile } from "../generated/sidecar/WrittenFile.js";

import { fileDigest } from "./file-digests.js";
import { pathState } from "./file-states.js";
import type { MainField, MainResults } from "./load-storybook-main.js";
import { inside, logical } from "./path-scope.js";
import {
  mergeStorybookInputs,
  observeStorybookInput,
} from "./storybook-inputs.js";
import type { StorybookInputs } from "./storybook-inputs.js";

/** What the worker of one `main.*` load tells its parent, at the time that it happens. */
export type MainMessage<Field extends MainField = MainField> =
  /** A module, a lookup, or a file that the load opened for reading. */
  | { kind: "input"; file: string; digest: string | null }
  /** The names of one file that the load read whole. */
  | { kind: "read"; files: string[]; digest: string }
  /** A path that the load changes, and its path behind the links at that time. */
  | { kind: "write"; files: string[] }
  /** The state of each path directly after a call that changed it or a folder above it. */
  | { kind: "left"; states: ReadonlyMap<string, string | null> }
  /** The load started or ended a process or a thread, which can write files too. */
  | { kind: "helper"; running: boolean }
  | { kind: "result"; result: Omit<MainResults[Field], "inputs"> };

/** The files of one load, kept outside its worker so that they outlive it. */
export class MainReads {
  readonly #inputs: StorybookInputs = new Map();
  readonly #whole: StorybookInputs = new Map();
  readonly #before: StorybookInputs = new Map();
  readonly #written = new Set<string>();
  readonly #left = new Map<string, string | null>();
  readonly #started = Date.now();
  #helped = false;
  #running = 0;

  add(message: Exclude<MainMessage, { kind: "result" }>): void {
    if (message.kind === "input")
      this.#read(this.#inputs, message.file, message.digest);
    else if (message.kind === "read")
      for (const file of message.files)
        this.#read(this.#whole, file, message.digest);
    else if (message.kind === "write")
      for (const file of message.files) {
        this.#written.add(file);
        for (const left of this.#left.keys())
          if (inside(file, left)) this.#left.delete(left);
      }
    else if (message.kind === "left")
      for (const [file, state] of message.states) this.#left.set(file, state);
    else {
      this.#helped = true;
      this.#running += message.running ? 1 : -1;
    }
  }

  #read(inputs: StorybookInputs, file: string, digest: string | null): void {
    observeStorybookInput(inputs, file, digest);
    if (!this.#changed(file, new Set([digest])))
      observeStorybookInput(this.#before, file, digest);
  }

  /** Whether a process of the load runs now. */
  get running(): boolean {
    return this.#running > 0;
  }

  /** All files. The first version of a file that the load opened is that of the open. */
  inputs(): StorybookInputs {
    mergeStorybookInputs(this.#inputs, this.#whole);
    return new Map(
      [...this.#inputs].sort(([left], [right]) =>
        left < right ? -1 : left > right ? 1 : 0,
      ),
    );
  }

  /**
   * The files that the load did not change itself. A process of the load that
   * still runs can change each file later.
   */
  unwrittenInputs(): StorybookInputs {
    if (this.running) return new Map();
    const inputs = this.inputs();
    for (const [file, versions] of inputs)
      if (this.#changed(file, versions)) inputs.delete(file);
    return inputs;
  }

  /**
   * What the load read in `root`, and the files there that it changed itself,
   * as it left them. Take it after the worker ended. Without it, Serve cannot
   * tell such a change from an edit.
   */
  async load(root: string): Promise<MainLoad> {
    const inputs = this.inputs();
    const changed = [...inputs].filter(([file, versions]) =>
      this.#changed(file, versions),
    );
    const files = new Set([...changed.map(([file]) => file), ...this.#written]);
    const written: WrittenFile[] = [];
    for (const file of files) {
      if (!inside(root, file)) continue;
      const now = pathState(file);
      if (now === null && fs.existsSync(file)) continue;
      // A process or a thread can write the file after the call that is known.
      const left = this.#helped ? undefined : this.#left.get(file);
      const digest = await fileDigest(file).catch(() => undefined);
      if (digest === undefined) continue;
      const state = left === undefined ? now : left;
      // Another program can change the file after the load left it.
      const same = pathState(file) === state;
      written.push({
        path: logical(root, file),
        digest: same ? digest : null,
        state,
      });
    }
    const reads = [...inputs.keys()].filter((file) => inside(root, file));
    return {
      sourceRoot: root,
      inputs: Object.fromEntries(
        reads.map((file) => [
          logical(root, file),
          [...(this.#before.get(file) ?? [])],
        ]),
      ),
      written,
    };
  }

  /**
   * Whether the load changed a file that it read, or a link or a folder on the
   * way to it. When the load ran a process or a thread, each file that changed
   * since the start of the load counts.
   */
  #changed(file: string, versions: ReadonlySet<string | null>): boolean {
    if (this.#helped && changedSince(file, this.#started, versions))
      return true;
    if (this.#written.size === 0) return false;
    const written = (name: string): boolean =>
      this.#written.has(name) ||
      (name !== path.dirname(name) && written(path.dirname(name)));
    return written(file) || written(physical(file));
  }
}

/** Whether a file changed after `time`, or is gone although a read found it. */
export function changedSince(
  file: string,
  time: number,
  versions: ReadonlySet<string | null>,
): boolean {
  try {
    const { ctimeMs, mtimeMs } = fs.statSync(file);
    return Math.max(ctimeMs, mtimeMs) >= time;
  } catch {
    return [...versions].some((digest) => digest !== null);
  }
}

/** The path behind the links of `file`, or of the folder of a file that is gone. */
export function physical(file: string): string {
  try {
    return fs.realpathSync(file);
  } catch {
    const folder = path.dirname(file);
    return folder === file
      ? file
      : path.join(physical(folder), path.basename(file));
  }
}
