import fs from "node:fs";
import path from "node:path";

import type { MainField, MainResults } from "./load-storybook-main.js";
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
  /** The load started or ended a process or a thread, which can write files too. */
  | { kind: "helper"; running: boolean }
  | { kind: "result"; result: Omit<MainResults[Field], "inputs"> };

/** The files of one load, kept outside its worker so that they outlive it. */
export class MainReads {
  readonly #inputs: StorybookInputs = new Map();
  readonly #whole: StorybookInputs = new Map();
  readonly #written = new Set<string>();
  readonly #started = Date.now();
  #helped = false;
  #running = 0;

  add(message: Exclude<MainMessage, { kind: "result" }>): void {
    if (message.kind === "input")
      observeStorybookInput(this.#inputs, message.file, message.digest);
    else if (message.kind === "read")
      for (const file of message.files)
        observeStorybookInput(this.#whole, file, message.digest);
    else if (message.kind === "write")
      for (const file of message.files) this.#written.add(file);
    else {
      this.#helped = true;
      this.#running += message.running ? 1 : -1;
    }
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
   * The files that the load did not change itself. Serve cannot tell such a
   * change from an edit, so it would load `main.*` again without end. A
   * process of the load that still runs can change each file later. After one
   * that ended, each file that changed since the start of the load counts.
   */
  unwrittenInputs(): StorybookInputs {
    if (this.running) return new Map();
    const inputs = this.inputs();
    if (this.#helped)
      for (const [file, versions] of inputs)
        if (changedSince(file, this.#started, versions)) inputs.delete(file);
    if (this.#written.size === 0) return inputs;
    const changed = (file: string) => {
      for (let name = file; ; name = path.dirname(name)) {
        if (this.#written.has(name)) return true;
        if (name === path.dirname(name)) return false;
      }
    };
    for (const file of inputs.keys())
      if (changed(file) || changed(physical(file))) inputs.delete(file);
    return inputs;
  }
}

/** Whether a file changed after `time`, or is gone although a read found it. */
function changedSince(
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
