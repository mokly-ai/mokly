/** What a trial of the modules of `NODE_OPTIONS` tells the core about the files that they load. */
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import {
  getEnvironmentData,
  isMainThread,
  setEnvironmentData,
  Worker,
} from "node:worker_threads";

import { inside } from "./path-scope.js";
import { addressFile } from "./preload-packages.js";

/** The core gives this variable to the trial alone. It holds the working repository. */
const variable = "MOKLY_PRELOAD_RECORDS";
/** Each thread of the trial gets this data, also one with another environment. */
const data = "mokly:preload-records";
const known = new Set<string>();
/** The functions of Node, before the trial observes them. */
const { readFileSync, statSync, writeSync } = fs;

interface Trial {
  /** The count of the threads that started without records, and of the threads that run. */
  threads: Int32Array;
  /** The folders whose files count with their bytes. */
  roots: string[];
}

/** Start the records of this thread, when it belongs to the trial. */
export function startRecords(): boolean {
  const installation = process.env[variable];
  if (isMainThread && installation !== undefined)
    setEnvironmentData(data, {
      threads: new Int32Array(new SharedArrayBuffer(8)),
      roots: [process.cwd(), installation],
    } satisfies Trial);
  // A child process is no part of the trial.
  delete process.env[variable];
  const trial = ownTrial();
  if (!trial) return false;
  const { threads } = trial;
  if (!isMainThread) Atomics.sub(threads, 0, 1);
  process.on("worker", (worker) => {
    Atomics.add(threads, 0, 1);
    // The thread of the asynchronous loaders never ends.
    if (!(worker instanceof Worker)) return;
    Atomics.add(threads, 1, 1);
    worker.once("exit", () => Atomics.sub(threads, 1, 1));
  });
  return true;
}

/** The trial of this thread, or nothing in another process. */
export function ownTrial(): Trial | undefined {
  return getEnvironmentData(data) as Trial | undefined;
}

/** Tell a file by its path or its address, with its bytes now. The core keeps only real files. */
export function recordFile(name: unknown): void {
  const text = name instanceof URL ? name.href : String(name);
  const file = addressFile(text) ?? text;
  if (typeof name === "number" || !name || known.has(file)) return;
  if (/^[a-z][a-z\d+.-]+:/i.test(file)) return;
  known.add(file);
  const place = path.resolve(file);
  write([place, bytes(place)]);
}

/**
 * Tell a file that Node finds. A program of a package is no module, and a tool can look it up in one
 * start and not in the next, such as a compiler behind a cache.
 */
export function recordLookup(name: unknown): void {
  const file = String(name);
  const module = /\.(?:[cm]?[jt]sx?|json|node|wasm)(?:[?#].*)?$/i.test(file);
  if (module || !/[\\/]node_modules[\\/]/.test(file)) recordFile(name);
}

/** Tell that the modules can load other files too. */
export function recordUnknown(): void {
  write(null);
}

/**
 * The digest of a file of the repository. It is nothing for a file of a package, whose version counts,
 * and for another file, which can change at each read or have no end.
 */
function bytes(file: string): string | null {
  const own = ownTrial()?.roots.some((root) => inside(root, file));
  if (!own || file.split(path.sep).includes("node_modules")) return null;
  try {
    if (!statSync(file).isFile()) return null;
    return createHash("sha256").update(readFileSync(file)).digest("hex");
  } catch {
    return "";
  }
}

/** Write one line at once, because another thread can write too. */
function write(record: [file: string, digest: string | null] | null): void {
  const line = `\n\x1e${JSON.stringify(record)}\n`;
  for (;;)
    try {
      writeSync(1, line);
      return;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "EAGAIN") throw error;
    }
}
