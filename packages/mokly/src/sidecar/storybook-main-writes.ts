import childProcess from "node:child_process";
import type { ChildProcess } from "node:child_process";
import { subscribe } from "node:diagnostics_channel";
import fs from "node:fs";
import promises from "node:fs/promises";
import { syncBuiltinESMExports } from "node:module";
import path from "node:path";
import workerThreads from "node:worker_threads";

import { filename } from "./postcss-read-options.js";
import { physical } from "./storybook-main-paths.js";

/**
 * The calls of `fs` that change a path, with the place of each path among their
 * arguments. `through` follows a link at the path, and `at` changes the link.
 */
const writers = {
  through: {
    appendFile: [0],
    copyFile: [1],
    truncate: [0],
    utimes: [0],
    writeFile: [0],
  },
  at: {
    link: [1],
    lutimes: [0],
    rename: [0, 1],
    rm: [0],
    rmdir: [0],
    symlink: [1],
    unlink: [0],
  },
  /** This changes a path below an existing folder, and only when the source has it. */
  into: { cp: [1] },
  /** This makes the missing folders on the way too. */
  makes: { mkdir: [0] },
} as const;

const { existsSync } = fs;

/** The names of a file that a write through its links reaches. */
export function writtenThrough(file: string): string[] {
  return [file, physical(file)];
}

function writtenAt(file: string): string[] {
  return [file, path.join(physical(path.dirname(file)), path.basename(file))];
}

/** The missing path at `file` and the missing folders above it. */
function missing(file: string): string[] {
  const parent = path.dirname(file);
  return parent === file || existsSync(file) ? [] : [file, ...missing(parent)];
}

function made(file: string): string[] {
  return writtenThrough(file).flatMap(missing);
}

function copied(file: string): string[] {
  return [...writtenThrough(file), ...made(file)];
}

/** What a watched call changes: the names before it runs, and again when it ends or throws. */
interface CallListener {
  before(files: readonly string[], args: readonly unknown[]): void;
  after(files: readonly string[], args: readonly unknown[]): void;
}

interface WriteListener {
  before(files: readonly string[]): void;
  after(files: readonly string[]): void;
  /** A call makes the missing folders `files`. */
  beforeMake(files: readonly string[]): void;
  /** A copy of `source` keeps the other entries of an existing folder at `files`. */
  beforeCopy(files: readonly string[], source: string): void;
  afterCopy(files: readonly string[], source: string): void;
  /** A call made the new folder `folder`, whose name only the call knows. */
  made(folder: string): void;
}

/**
 * Tell `listener` about each path that a later `fs` call changes.
 * `observeDescriptors` sees the files that a call opens for writing.
 */
export function observeWrites(listener: WriteListener): void {
  observe(writers.through, writtenThrough, listener);
  observe(writers.at, writtenAt, listener);
  observe(writers.into, copied, {
    before: (files, [source]) => {
      listener.beforeCopy(files, path.resolve(filename(source) ?? ""));
    },
    after: (files, [source]) => {
      listener.afterCopy(files, path.resolve(filename(source) ?? ""));
    },
  });
  observe(writers.makes, made, {
    before: (files) => {
      listener.beforeMake(files);
    },
    after: (files) => {
      listener.after(files);
    },
  });
  observeTemporary(listener);
  syncBuiltinESMExports();
}

function observe(
  calls: Readonly<Record<string, readonly number[]>>,
  names: (file: string) => string[],
  listener: CallListener,
): void {
  for (const [name, places] of Object.entries(calls))
    for (const [target, method] of [
      [fs, name],
      [fs, `${name}Sync`],
      [promises, name],
    ] as const) {
      const original: unknown = Reflect.get(target, method);
      if (typeof original !== "function") continue;
      Reflect.set(target, method, function (...args: unknown[]): unknown {
        const files = places.flatMap((place) => {
          const file = filename(args[place]);
          return file === undefined ? [] : names(path.resolve(file));
        });
        if (files.length === 0) return Reflect.apply(original, target, args);
        listener.before(files, args);
        const done = args.at(-1);
        if (typeof done === "function")
          return Reflect.apply(original, target, [
            ...args.slice(0, -1),
            function (this: unknown, ...values: unknown[]): unknown {
              listener.after(files, args);
              return Reflect.apply(done, this, values);
            },
          ]);
        let result: unknown;
        try {
          result = Reflect.apply(original, target, args);
        } finally {
          if (!(result instanceof Promise)) listener.after(files, args);
        }
        return result instanceof Promise
          ? result.finally(() => {
              listener.after(files, args);
            })
          : result;
      });
    }
}

function observeTemporary(listener: WriteListener): void {
  const made = (folder: unknown) => {
    const file = filename(folder);
    if (file !== undefined)
      writtenAt(file).forEach((name) => listener.made(name));
  };
  const { mkdtemp, mkdtempSync } = fs;
  const promised = promises.mkdtemp;
  const wrapped = {
    mkdtempSync(...args: unknown[]): unknown {
      const folder: unknown = Reflect.apply(mkdtempSync, fs, args);
      made(folder);
      return folder;
    },
    mkdtemp(...args: unknown[]): unknown {
      const done = args.at(-1);
      if (typeof done !== "function") return Reflect.apply(mkdtemp, fs, args);
      return Reflect.apply(mkdtemp, fs, [
        ...args.slice(0, -1),
        function (this: unknown, ...values: unknown[]): unknown {
          made(values[1]);
          return Reflect.apply(done, this, values);
        },
      ]);
    },
  };
  Object.assign(fs, wrapped);
  Reflect.set(promises, "mkdtemp", async (...args: unknown[]) => {
    const folder: unknown = await Reflect.apply(promised, promises, args);
    made(folder);
    return folder;
  });
}

/**
 * Tell when this thread starts and ends another process or thread, whose writes
 * no observer here sees. A thread ends with this one, so only its start counts.
 */
export function observeHelpers(onHelper: (running: boolean) => void): void {
  subscribe("child_process", (message) => {
    onHelper(true);
    const { process: child } = message as { process: ChildProcess };
    let running = true;
    const ended = () => {
      if (running) onHelper(false);
      running = false;
    };
    // A child that did not start gives only `close`.
    child.once("exit", ended);
    child.once("close", ended);
  });
  // The channel of `node:worker_threads` also names the loader thread of Node itself.
  const { Worker } = workerThreads;
  workerThreads.Worker = class extends Worker {
    constructor(...args: ConstructorParameters<typeof Worker>) {
      onHelper(true);
      onHelper(false);
      super(...args);
    }
  };
  for (const name of ["execFileSync", "execSync", "spawnSync"] as const) {
    const original: unknown = childProcess[name];
    Reflect.set(childProcess, name, (...args: unknown[]): unknown => {
      onHelper(true);
      try {
        return Reflect.apply(original as () => unknown, childProcess, args);
      } finally {
        onHelper(false);
      }
    });
  }
  syncBuiltinESMExports();
}
