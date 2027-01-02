import fs from "node:fs";
import promises from "node:fs/promises";
import { syncBuiltinESMExports } from "node:module";
import path from "node:path";

import { readOnly } from "./postcss-read-descriptors.js";
import { filename } from "./postcss-read-options.js";

/** The calls of `fs` that give a path new content, with the place of the path. */
const writers = {
  appendFile: 0,
  copyFile: 1,
  cp: 1,
  link: 1,
  open: 0,
  rename: 1,
  writeFile: 0,
} as const;

/**
 * The state of each file after the last call of this process that wrote it, by the real path.
 * A descriptor can still write, so a file that a call opened has no state. The state of a file
 * that nobody can read, such as a link that leads back to itself, is `null`. So is the state of
 * a file that a folder copy left as it was.
 */
const written = new Map<string, string | null | undefined>();
const realPath = fs.realpathSync.native;
// The setup load watches the calls of `fs`, and these reads must stay out of its record.
const { closeSync, openSync, readSync, statSync } = fs;
let observed = false;
let keepsStates = true;

/**
 * Whether the code of this process wrote `file`, a real path. No time tells this, because a
 * build in another process can write the file at any moment. Writes of a child process or of
 * native code stay unseen.
 */
export function wroteFile(file: string): boolean {
  return written.has(file);
}

/** Whether `file`, a real path, still has the text that this process wrote. */
export function madeFile(file: string): boolean {
  const state = written.get(file);
  if (state === undefined) return written.has(file);
  return state !== null && state === fileState(file);
}

/** Whether the code of this process wrote a file. */
export function wroteFiles(): boolean {
  return written.size > 0;
}

/**
 * Keep the name of each file that a later `fs` call of this process writes, and with `states` also
 * its state. A PostCSS process uses only the names. It records each read before this module loads,
 * so the check of a copied file would count there as a read of the plugin.
 */
export function observeWrittenFiles({ states = true } = {}): void {
  if (observed) return;
  observed = true;
  keepsStates = states;
  for (const [name, place] of Object.entries(writers)) {
    observe(fs, `${name}Sync`, place);
    observe(fs, name, place);
    observe(promises, name, place);
  }
  syncBuiltinESMExports();
}

function observe(target: object, name: string, place: number): void {
  const original = Reflect.get(target, name) as (...args: unknown[]) => unknown;
  const observed = function (this: unknown, ...args: unknown[]): unknown {
    const file = filename(args[place]);
    const source = name.startsWith("cp") ? filename(args[0]) : undefined;
    const done = args.at(-1);
    const opens = name.startsWith("open");
    const flags = typeof args[1] === "function" ? undefined : args[1];
    if (file === undefined || (opens && readOnly(flags)))
      return Reflect.apply(original, this, args);
    if (typeof done === "function")
      return Reflect.apply(original, this, [
        ...args.slice(0, -1),
        function (this: unknown, ...values: unknown[]): unknown {
          if (!values[0]) keep(file, source, opens);
          return Reflect.apply(done, this, values);
        },
      ]);
    const result = Reflect.apply(original, this, args);
    if (!(result instanceof Promise)) {
      keep(file, source, opens);
      return result;
    }
    return result.then((value: unknown) => {
      keep(file, source, opens);
      return value;
    });
  };
  Object.defineProperty(observed, "name", { value: original.name });
  Reflect.set(target, name, observed);
}

function fileState(file: string): string | null {
  try {
    const { ino, size, mtimeNs } = statSync(file, { bigint: true });
    return [ino, size, mtimeNs].join(" ");
  } catch {
    return null;
  }
}

/** Whether a copy wrote `file`. With `force: false` or a filter it leaves some files as they are. */
function sameText(from: string, file: string): boolean {
  try {
    const { size } = statSync(from);
    const written = statSync(file);
    if (!written.isFile() || written.size !== size) return false;
    return bytes(from, size).equals(bytes(file, size));
  } catch {
    return false;
  }
}

function bytes(file: string, size: number): Buffer {
  const handle = openSync(file, "r");
  try {
    const content = Buffer.alloc(size);
    for (let place = 0; place < size;) {
      const read = readSync(handle, content, place, size - place, place);
      if (!read) break;
      place += read;
    }
    return content;
  } finally {
    closeSync(handle);
  }
}

/** Keep `file`, or each file below this folder that the call took from `source`. */
function keep(file: string, source = file, opens = false): void {
  const write = (file: string, from = file) => {
    if (keepsStates && (from === file || sameText(from, file)))
      written.set(file, opens ? undefined : fileState(file));
    else if (!written.has(file)) written.set(file, null);
  };
  try {
    const real = realPath(file);
    if (!statSync(source).isDirectory())
      write(real, source === file ? real : source);
    else
      for (const name of fs.readdirSync(source, { recursive: true }))
        write(path.join(real, String(name)), path.join(source, String(name)));
  } catch {
    // The file is gone again.
  }
}
