/** What a trial of the modules of `NODE_OPTIONS` tells the core about the files that they load. */
import { writeSync } from "node:fs";
import path from "node:path";
import {
  getEnvironmentData,
  isMainThread,
  setEnvironmentData,
} from "node:worker_threads";

import { addressFile } from "./preload-packages.js";

/** The core gives this variable to the trial alone. */
const variable = "MOKLY_PRELOAD_RECORDS";
/** Each thread of the trial gets this data, also one with another environment. */
const data = "mokly:preload-records";
const known = new Set<string>();

/** Start the records of this thread, when it belongs to the trial. */
export function startRecords(): boolean {
  if (isMainThread && process.env[variable] === "trial")
    setEnvironmentData(data, new Int32Array(new SharedArrayBuffer(4)));
  // A child process is no part of the trial.
  delete process.env[variable];
  const silent = silentThreads();
  if (!silent) return false;
  if (!isMainThread) Atomics.sub(silent, 0, 1);
  process.on("worker", () => Atomics.add(silent, 0, 1));
  return true;
}

/** The count of the threads that started without records, or nothing outside the trial. */
export function silentThreads(): Int32Array | undefined {
  return getEnvironmentData(data) as Int32Array | undefined;
}

/** Tell a file by its path or its address. The core keeps only the ones that exist. */
export function recordFile(name: unknown): void {
  const text = name instanceof URL ? name.href : String(name);
  const file = addressFile(text) ?? text;
  if (typeof name === "number" || !name || known.has(file)) return;
  if (/^[a-z][a-z\d+.-]+:/i.test(file)) return;
  known.add(file);
  write(path.resolve(file));
}

/** Tell that the modules can load other files too. */
export function recordUnknown(): void {
  write(null);
}

/** Write one line at once, because another thread can write too. */
function write(file: string | null): void {
  const line = `\n\x1e${JSON.stringify(file)}\n`;
  for (;;)
    try {
      writeSync(1, line);
      return;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "EAGAIN") throw error;
    }
}
