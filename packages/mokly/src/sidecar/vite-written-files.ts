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
  /** The order of the call among the calls of this process. */
  order: number;
  /**
   * The state after the call, or nothing for a descriptor that can still write. The state of a
   * file that nobody can read, such as a link that leads back to itself, is `null`.
   */
  state: string | null | undefined;
}

/** The last call of this process that wrote each file, by the real path. */
const written = new Map<string, Write>();
/** The last call of this process that removed each file or folder, by its real path. */
const removed = new Map<string, number>();
/** The removals that did not end yet. */
const removals = new Set<Promise<unknown>>();
const realPath = fs.realpathSync.native;
const { statSync } = fs;
let calls = 0;
let observed = false;

/**
 * Whether the code of this process wrote `file`, a real path. No time tells this, because a
 * build in another process can write the file at any moment. Writes of a child process or of
 * native code stay unseen.
 */
export function wroteFile(file: string): boolean {
  return written.has(file);
}

/** Whether nobody saved `file`, a real path, after this process wrote it. */
export function madeFile(file: string): boolean {
  const write = written.get(file);
  if (!write || write.state === null) return false;
  return write.state === undefined || write.state === fileState(file);
}

/** Whether this process wrote `file`, a real path, and then removed it. */
export function removedFile(file: string): boolean {
  const write = written.get(file);
  if (!write) return false;
  for (let place = file; ; place = path.dirname(place)) {
    if ((removed.get(place) ?? 0) > write.order) return true;
    if (place === path.dirname(place)) return false;
  }
}

/** Wait for the removals that run. A tool can go on before its removal ends. */
export async function endRemovals(): Promise<void> {
  await Promise.all(removals);
}

/** Whether the code of this process wrote a file. */
export function wroteFiles(): boolean {
  return written.size > 0;
}

/** Keep the name of each file that a later `fs` call of this process writes or removes. */
export function observeWrittenFiles(): void {
  if (observed) return;
  observed = true;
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

/** Call `original`, and run `ended` after it, also when it ends later. */
function call(
  original: Call,
  self: unknown,
  args: unknown[],
  ended: (error?: unknown) => void,
): unknown {
  const done = args.at(-1);
  if (typeof done === "function")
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
    const opens = name.startsWith("open");
    return function (...args) {
      const file = filename(args[place]);
      const source = name.startsWith("cp") ? filename(args[0]) : undefined;
      const flags = typeof args[1] === "function" ? undefined : args[1];
      if (file === undefined || (opens && readOnly(flags)))
        return Reflect.apply(original, this, args);
      return call(original, this, args, (error) => {
        if (!error) keep(file, source, opens);
      });
    };
  });
}

function observeRemovals(target: object, name: string): void {
  replace(target, name, (original) => {
    return function (...args) {
      const file = filename(args[0]);
      if (file === undefined || !written.size)
        return Reflect.apply(original, this, args);
      let resolve = () => {};
      const promise = new Promise<void>((end) => (resolve = end));
      removals.add(promise);
      const ended = () => {
        removals.delete(promise);
        resolve();
      };
      removed.set(
        path.join(realFile(path.dirname(file)), path.basename(file)),
        ++calls,
      );
      try {
        return call(original, this, args, ended);
      } catch (error) {
        ended();
        throw error;
      }
    };
  });
}

function realFile(file: string): string {
  try {
    return realPath(file);
  } catch {
    return file;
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

/** Keep `file`, or each file below this folder that the call took from `source`. */
function keep(file: string, source = file, opens = false): void {
  const order = ++calls;
  const write = (file: string) =>
    written.set(file, { order, state: opens ? undefined : fileState(file) });
  try {
    const real = realPath(file);
    if (!statSync(source).isDirectory()) write(real);
    else
      for (const name of fs.readdirSync(source, { recursive: true }))
        write(path.join(real, String(name)));
  } catch {
    // The file is gone again.
  }
}
