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

/** The calls of `fs` that remove their first path. */
const removers = ["rename", "rm", "rmdir", "unlink"] as const;

interface Write {
  /**
   * The state after the call, or nothing for a descriptor that can still write. The state of a
   * file that nobody can read, such as a link that leads back to itself, is `null`.
   * So is the state of a file that a folder copy left as it was.
   */
  state: string | null | undefined;
  /** Whether this process removed the file while nobody else had saved it. */
  removed: boolean;
}

/** The last call of this process that wrote each file, by the real path. */
const written = new Map<string, Write>();
/** The removals that did not end yet. */
const removals = new Set<Promise<void>>();
const realPath = fs.realpathSync.native;
// The setup load watches the calls of `fs`, and these reads must stay out of its record.
const { closeSync, fstatSync, lstatSync, openSync, readSync, statSync } = fs;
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
  const write = written.get(file);
  if (!write || write.state === null) return false;
  const state = fileState(file);
  return write.state === undefined ? state !== null : write.state === state;
}

/** Whether this process wrote `file`, a real path, and then removed that text. */
export function removedFile(file: string): boolean {
  return !!written.get(file)?.removed;
}

/** Wait for the removals that run. A tool can go on before its removal ends. */
export async function endRemovals(): Promise<void> {
  while (removals.size) await Promise.all(removals);
}

/** Whether the code of this process wrote a file. */
export function wroteFiles(): boolean {
  return written.size > 0;
}

/**
 * Keep the name of each file that a later `fs` call of this process writes or removes, and with
 * `states` also its state. A PostCSS process uses only the names. It records each read before this
 * module loads, so the check of a copied file would count there as a read of the plugin.
 */
export function observeWrittenFiles({ states = true } = {}): void {
  if (observed) return;
  observed = true;
  keepsStates = states;
  for (const [name, place] of Object.entries(writers)) {
    observeWrites(fs, `${name}Sync`, place);
    observeWrites(fs, name, place);
    observeWrites(promises, name, place);
  }
  for (const name of removers) {
    observeRemovals(fs, `${name}Sync`);
    observeRemovals(fs, name);
    observeRemovals(promises, name);
  }
  syncBuiltinESMExports();
}

type Call = (this: unknown, ...args: unknown[]) => unknown;

function replace(
  target: object,
  name: string,
  wrap: (original: Call) => Call,
): void {
  const original = Reflect.get(target, name) as Call;
  const replacement = wrap(original);
  Object.defineProperty(replacement, "name", { value: original.name });
  Reflect.set(target, name, replacement);
}

/** Whether a function takes a callback. Each other form of `fs` ignores one. */
function takesCallback(target: object, name: string): boolean {
  return target === fs && !name.endsWith("Sync");
}

/** Call `original`, and run `ended` after it, also when it ends later. */
function call(
  original: Call,
  self: unknown,
  args: unknown[],
  callbacks: boolean,
  ended: (error?: unknown) => void,
): unknown {
  const done = args.at(-1);
  if (callbacks && typeof done === "function")
    return Reflect.apply(original, self, [
      ...args.slice(0, -1),
      function (this: unknown, ...values: unknown[]): unknown {
        ended(values[0]);
        return Reflect.apply(done, this, values);
      },
    ]);
  const result = Reflect.apply(original, self, args);
  if (!(result instanceof Promise)) {
    ended();
    return result;
  }
  return result.then(
    (value: unknown) => {
      ended();
      return value;
    },
    (error: unknown) => {
      ended(error ?? true);
      throw error;
    },
  );
}

function observeWrites(target: object, name: string, place: number): void {
  replace(target, name, (original) => {
    const callbacks = takesCallback(target, name);
    const opens = name.startsWith("open");
    return function (...args) {
      const file = filename(args[place]);
      const source = name.startsWith("cp") ? filename(args[0]) : undefined;
      const flags = typeof args[1] === "function" ? undefined : args[1];
      if (file === undefined || (opens && readOnly(flags)))
        return Reflect.apply(original, this, args);
      return call(original, this, args, callbacks, (error) => {
        if (!error) keep(file, source, opens);
      });
    };
  });
}

function observeRemovals(target: object, name: string): void {
  replace(target, name, (original) => {
    const callbacks = takesCallback(target, name);
    return function (...args) {
      const file = filename(args[0]);
      const writes = file === undefined ? [] : writesAt(file);
      if (!writes.length) return Reflect.apply(original, this, args);
      let resolve = () => {};
      const removal = new Promise<void>((end) => (resolve = end));
      removals.add(removal);
      const ended = (error?: unknown) => {
        if (!error) for (const write of writes) write.removed = true;
        removals.delete(removal);
        resolve();
      };
      try {
        return call(original, this, args, callbacks, ended);
      } catch (error) {
        ended(error ?? true);
        throw error;
      }
    };
  });
}

/** The writes of the files at or below `file` that still have the text of this process. */
function writesAt(file: string): Write[] {
  if (!written.size) return [];
  const folder = path.dirname(file);
  let real = file;
  try {
    real = path.join(realPath(folder), path.basename(file));
  } catch {
    // The folder is gone.
  }
  const write = written.get(real);
  if (write) return madeFile(real) ? [write] : [];
  if (!isFolder(real)) return [];
  return [...written].flatMap(([name, write]) =>
    name.startsWith(real + path.sep) && madeFile(name) ? [write] : [],
  );
}

function isFolder(file: string): boolean {
  try {
    return lstatSync(file).isDirectory();
  } catch {
    return false;
  }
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
    const written = statSync(file);
    if (!written.isFile() || written.size !== statSync(from).size) return false;
    const text = ownRead(from);
    return !!text && !!ownRead(file)?.equals(text);
  } catch {
    return false;
  }
}

/** Read a file, or give nothing for one that cannot be read. No record counts this read. */
export function ownRead(file: string): Buffer | undefined {
  let handle: number | undefined;
  try {
    handle = openSync(file, "r");
    const content = Buffer.alloc(fstatSync(handle).size);
    let place = 0;
    for (let read = 1; read && place < content.length; place += read)
      read = readSync(handle, content, place, content.length - place, place);
    return content.subarray(0, place);
  } catch {
    return undefined;
  } finally {
    if (handle !== undefined) closeSync(handle);
  }
}

/** Keep `file`, or each file below this folder that the call took from `source`. */
function keep(file: string, source = file, opens = false): void {
  const write = (file: string, from = file) => {
    if (keepsStates && (from === file || sameText(from, file))) {
      const state = opens ? undefined : fileState(file);
      written.set(file, { state, removed: false });
    } else if (!written.has(file))
      written.set(file, { state: null, removed: false });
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
